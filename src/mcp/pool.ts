/**
 * ONE MCP pool for the whole machine, shared by every fox instance and every
 * config.
 *
 * `buildRegistry` runs per turn (`loop/turn.ts:501`), so before this file every
 * fox process dialed its own MCP children: N TUI windows, a `--acp` server and
 * each `task` subagent meant N chrome-devtools stacks. Measured on this machine:
 * a second instance on the same Chrome profile costs +327 MiB of *private*
 * memory and a 30-45 s cold start, while the TUI front-end it serves is ~5 MiB.
 * The pool is the part worth sharing, not the loop.
 *
 * Shape: a detached `fox --mcp-pool <sock>` owns the clients and answers over a
 * unix socket. Each instance still sees the single `mcp` tool it always had.
 *
 * There is exactly ONE daemon (fixed socket name, no config hash). It holds
 * every server any instance has ever asked for, keyed by SERVER NAME, and dials
 * incrementally — so two configs that both name `chrome` share one child
 * instead of spawning two. Each caller still only SEES the servers its own
 * config declares: the daemon filters the catalog it returns, so a user with
 * `[mcpServers.chrome]` never gets `pg` tools appearing because another window
 * configured postgres.
 *
 * Lifetime is the daemon's own: it exits after IDLE_EXIT_MS with no connections
 * and kills what it owns. An instance shutting down closes its socket and
 * nothing else — a session ending must not stop servers another session is
 * using.
 *
 * Deliberately NOT shared: tool execution generally, the loop, the session store.
 * Those are ~3.4 MiB of private memory per instance and a protocol each; the MCP
 * pool is ~58 MiB per instance and needs only two messages.
 */
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { connect as netConnect, createServer, type Socket } from "node:net";
import { dirname, join } from "node:path";
import { agentHome } from "../core/paths.ts";
import { childEnv } from "../core/childenv.ts";
import { canSelfExec, selfCommand } from "../core/selfexec.ts";
import { daemonArgv, POOL_FLAG } from "../core/restart.ts";
import { pidAlive } from "../core/proc.ts";
import type { McpServerConfig } from "../core/config.ts";
import type { Tool, ToolContext, ToolResult } from "../core/tool.ts";
import type { McpToolInfo } from "./client.ts";
import { fail } from "../core/tool.ts";

/** argv flag the daemon entry point (and the spawner) agree on. Defined in core/restart.ts
 * (the daemon argv builder lives there; defining it here would be a cycle) and re-exported. */
export { POOL_FLAG };

/** No connections for this long and the daemon exits: nothing outlives its users forever. */
const IDLE_EXIT_MS = 10 * 60_000;
/** How long a spawner waits for the daemon's socket, or for a concurrent one's bind. */
const CONNECT_DEADLINE_MS = 5_000;
/** How long a reload lets in-flight calls finish before it execs anyway. */
const RELOAD_DRAIN_MS = 30_000;
/**
 * How long a client waits on a `starting` marker instead of spawning. Longer
 * than CONNECT_DEADLINE_MS on purpose: a reload re-dials MCP children, and the
 * handshake is the thing that takes 30-45 s, not the daemon coming back.
 */
const RELOAD_WAIT_MS = 45_000;
/** A single MCP call can legitimately take minutes (a browser navigation). */
const CALL_TIMEOUT_MS = 15 * 60_000;
/**
 * Pool wire protocol version. New clients send it with every request; a daemon
 * from before it existed answers anyway, in the shape those old clients expect
 * (a string-name catalog), so a client/binary upgrade never has to restart a
 * healthy shared daemon to keep working.
 */
const PROTO = 2;

/**
 * The daemon's socket. ONE name, not a config hash.
 *
 * The old path carried `sha256(config).slice(0,16)`, which meant every distinct
 * server set got its own daemon — so `{chrome}` and `{chrome,pg}` each spawned a
 * daemon and `chrome` ran TWICE, on the same profile, which is the exact
 * duplication the pool exists to prevent.
 */
export function poolSocketPath(): string {
  return join(agentHome(), "mcp-pool.sock");
}

/**
 * Marker written while the daemon swaps binaries (drain → unlink → execve).
 *
 * A client that finds the socket gone has two bad options without it: spawn a
 * second daemon (its bind fails, but it races the reload) or fall back to
 * dialing MCP children locally (`tools/index.ts:176`) — 58 MiB and a 30-45 s
 * handshake per server, the exact cost the pool exists to remove. The marker
 * says "a reload is in progress, wait for it" so the client waits instead.
 */
type ReloadMarker = { phase: "starting" | "ready" | "failed"; pid: number };

function poolReloadMarkerPath(): string {
  return join(agentHome(), "mcp-pool.reload");
}

function writeReloadMarker(m: ReloadMarker): void {
  try {
    writeFileSync(poolReloadMarkerPath(), JSON.stringify(m));
  } catch {}
}

function readReloadMarker(): ReloadMarker | null {
  try {
    const m = JSON.parse(readFileSync(poolReloadMarkerPath(), "utf8")) as ReloadMarker;
    return m && typeof m.phase === "string" && typeof m.pid === "number" ? m : null;
  } catch {
    return null;
  }
}

/**
 * Identity of the code this process is running, from the file it was loaded
 * from: the executable itself when compiled, the entry file from source. A
 * rebuilt binary changes size/mtime, which is what a reload compares.
 */
function daemonBuildId(): string {
  try {
    const { command, args } = selfCommand();
    if (!args.length) {
      // Compiled: the executable IS the code.
      const st = statSync(command);
      return `${st.size}-${Math.trunc(st.mtimeMs)}`;
    }
    // From source the daemon loads many files, not just the entry: using the
    // entry's stat alone missed every edit outside cli.ts, so a dev `/reload`
    // silently did nothing. The newest mtime + total size across src/ is the
    // honest identity of the code the daemon would load next.
    const dir = dirname(args[0]!);
    let newest = 0;
    let total = 0;
    for (const f of readdirSync(dir, { recursive: true }) as string[]) {
      if (!f.endsWith(".ts")) continue;
      try {
        const st = statSync(join(dir, f));
        if (st.mtimeMs > newest) newest = st.mtimeMs;
        total += st.size;
      } catch {}
    }
    return `${total}-${Math.trunc(newest)}`;
  } catch {
    return "unknown";
  }
}

/** One newline-delimited JSON request/response channel. Client asks, daemon answers. */
class Link {
  private buf = "";
  private decoder = new TextDecoder();
  private pending = new Map<number, (v: unknown) => void>();
  private nextId = 1;
  closed = false;

  constructor(
    readonly sock: Socket,
    private onRequest?: (msg: Record<string, unknown>) => Promise<unknown>,
    /** unsolicited daemon->client messages (e.g. MCP progress deltas) */
    public onEvent?: (msg: Record<string, unknown>) => void,
  ) {
    sock.on("data", (b: Buffer) => {
      this.buf += this.decoder.decode(b, { stream: true });
      let i: number;
      while ((i = this.buf.indexOf("\n")) >= 0) {
        const line = this.buf.slice(0, i);
        this.buf = this.buf.slice(i + 1);
        if (line) void this.dispatch(line);
      }
    });
    sock.on("close", () => this.teardown());
    sock.on("error", () => this.teardown());
  }

  private teardown() {
    if (this.closed) return;
    this.closed = true;
    for (const done of this.pending.values()) done(undefined);
    this.pending.clear();
  }

  private async dispatch(line: string) {
    let msg: Record<string, unknown> & { id?: number; result?: unknown; error?: unknown };
    try {
      msg = JSON.parse(line);
    } catch {
      return; // one garbled line is one bad message, not a broken channel
    }
    if (typeof msg.id !== "number") {
      this.onEvent?.(msg);
      return;
    }
    const waiting = this.pending.get(msg.id);
    if (waiting) {
      this.pending.delete(msg.id);
      return waiting(msg.error ? { error: String(msg.error) } : msg.result);
    }
    if (!this.onRequest) return;
    try {
      this.send({ id: msg.id, result: await this.onRequest(msg) });
    } catch (e) {
      this.send({ id: msg.id, error: (e as Error).message });
    }
  }

  send(obj: unknown) {
    if (this.closed) return;
    try {
      this.sock.write(JSON.stringify(obj) + "\n");
    } catch {
      this.teardown();
    }
  }

  /** fire-and-forget: no id, no reply expected (e.g. progress deltas) */
  notify(obj: Record<string, unknown>) {
    this.send(obj);
  }

  request(msg: Record<string, unknown>, timeoutMs = CALL_TIMEOUT_MS): Promise<unknown> {
    if (this.closed) return Promise.resolve(undefined);
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      if (timeoutMs > 0) {
        const t = setTimeout(() => {
          if (this.pending.delete(id)) resolve({ error: `pool timed out after ${timeoutMs}ms` });
        }, timeoutMs);
        t.unref?.();
      }
      this.send({ ...msg, id });
    });
  }
}

/**
 * The daemon. Dialed on the FIRST request, not at listen: the socket exists
 * immediately so a concurrent spawner connects here instead of starting a
 * second pool, while the 30-45 s MCP handshake happens once, behind the first
 * caller that actually needs it.
 */
/**
 * Is a live daemon answering on this socket path?
 *
 * Distinguishes "another daemon owns this" from "a socket FILE is left over"
 * — the two states `existsSync` cannot tell apart. A leftover file (SIGKILL,
 * a crashed daemon) accepts no connection, so the caller may safely replace it;
 * a live one answers, and must not be displaced.
 *
 * Uses the same `connect()` the clients use, so the answer is exactly "would a
 * client reach a daemon here". The probe Link is closed immediately: holding it
 * would count as a connection and keep the daemon from ever going idle.
 */
async function daemonAnswers(sockPath: string): Promise<boolean> {
  if (!existsSync(sockPath)) return false;
  const link = await connect(sockPath);
  if (!link) return false;
  link.sock.destroy();
  return true;
}

export async function runPoolDaemon(sockPath: string): Promise<void> {
  // A daemon that is ALREADY SERVING this path must not be displaced.
  //
  // Unlinking first (the old behaviour) let two daemons run at once: the
  // newcomer deleted the live socket out from under its owner and bound a new
  // one, so clients connected before the swap stayed on the old daemon and new
  // ones landed on the new one — two independent pools, each with its own MCP
  // children, which is exactly the per-instance cost this daemon exists to
  // remove. The old daemon was also unreachable by path and never exited,
  // because it still had connections. Verified: two daemons, one socket path.
  //
  // Probing first keeps BOTH properties: a live daemon is never stolen from,
  // and a socket file left behind by a SIGKILL (no listener) still gets
  // replaced.
  if (await daemonAnswers(sockPath)) process.exit(0);
  try {
    if (existsSync(sockPath)) rmSync(sockPath, { force: true });
  } catch {}

  // What each live connection last declared. Every request carrying `servers`
  // states the caller's WHOLE config, not a delta, so the union of these sets
  // is exactly what the pool is allowed to hold. Without this a server
  // deleted from a caller's config kept its slot, child and tools until the
  // daemon exited — `mcpAddServers` only ever grows the pool.
  const declaredByConn = new Map<Socket, Set<string>>();

  // Slot mutations are serialized: add and remove both rewrite the slot map
  // and rebuild the tool face, and a remove landing mid-dial would orphan the
  // child that add just spawned.
  let mutations: Promise<unknown> = Promise.resolve();
  const serialize = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = mutations.then(fn, fn);
    mutations = run.then(
      () => {},
      () => {},
    );
    return run;
  };

  /**
   * Drop pool slots no live connection declares any more.
   *
   * Keeps every slot when NO live connection declares anything: that is the
   * last-caller-disconnected case (or a bare probe), where the pool keeps its
   * children for reuse and the idle timer is what ends the daemon.
   */
  const reconcile = () =>
    serialize(async () => {
      const { mcpRemoveServers, mcpStatus } = await import("./client.ts");
      // Guard on whether ANY client is still connected-and-declaring, not on
      // whether the union is non-empty: a client that declares {} (the last
      // server was removed from its config) is a real declaration and must
      // prune everything. Only "no connection at all" keeps the pool warm.
      if (!declaredByConn.size) return;
      const live = new Set<string>();
      for (const names of declaredByConn.values()) for (const n of names) live.add(n);
      const stale = Object.keys(mcpStatus()).filter((n) => !live.has(n));
      if (stale.length) await mcpRemoveServers(stale);
    });

  /**
   * Bring the pool up to the union of every config seen so far, then answer
   * from it.
   *
   * INCREMENTAL on purpose. The old daemon memoized ONE dial behind
   * `dialing ??= …`, keyed on the first caller's config and never invalidated —
   * so a second instance asking for one more server silently received the first
   * instance's tool set, forever. `mcpAddServers` dials only what is genuinely
   * new or changed, so a `chrome` bridge already running for one window is not
   * re-dialed because another window mentions postgres.
   */
  const ensure = (servers: Record<string, McpServerConfig> | undefined): Promise<void> => {
    if (!servers || !Object.keys(servers).length) return Promise.resolve();
    return serialize(async () => {
      const { mcpAddServers } = await import("./client.ts");
      for (const w of await mcpAddServers(servers)) process.stderr.write(`fox-agent: ${w}\n`);
    });
  };



  let conns = 0;
  let inflight = 0;
  let reloading = false;
  // The build this process booted with — a reload that sees the same id would
  // exec onto identical code and re-pay every MCP handshake for nothing.
  const bootBuild = daemonBuildId();
  let idle: ReturnType<typeof setTimeout> | undefined;
  const armIdle = () => {
    if (idle) clearTimeout(idle);
    idle = setTimeout(() => {
      if (conns > 0) return;
      void (async () => {
        const { closeMcp } = await import("./client.ts");
        closeMcp();
        try {
          rmSync(sockPath, { force: true });
        } catch {}
        try {
          rmSync(poolReloadMarkerPath(), { force: true });
        } catch {}
        process.exit(0);
      })();
    }, IDLE_EXIT_MS);
    idle.unref?.();
  };

  /**
   * Swap this daemon onto the binary on disk: mark, drain, unlink, execve.
   *
   * The marker goes down FIRST so a client that finds the socket gone waits
   * for the reload instead of spawning a second daemon or dialing MCP children
   * locally. Drain (not kill) because an MCP call can take minutes: `call`
   * holds `inflight` while it runs, and the exec waits for it to reach 0 or
   * for RELOAD_DRAIN_MS.
   *
   * execve keeps the PID, so the marker's pid stays valid across the swap and
   * the new process (same runPoolDaemon) rewrites the phase to `ready`.
   */
  const scheduleReload = () => {
    if (reloading) return;
    reloading = true;
    writeReloadMarker({ phase: "starting", pid: process.pid });
    void (async () => {
      const deadline = Date.now() + RELOAD_DRAIN_MS;
      while (inflight > 0 && Date.now() < deadline) await Bun.sleep(25);
      const { closeMcpAwait } = await import("./client.ts");
      // AWAIT, not fire-and-forget: execve races a detached close, so a child that
      // ignores the polite close (chrome-devtools) outlives the swap. Bounded by
      // MCP_CLOSE_TIMEOUT_MS per server, which still fits in RELOAD_WAIT_MS.
      await closeMcpAwait();
      try {
        rmSync(sockPath, { force: true });
      } catch {}
      try {
        srv.close();
      } catch {}
      const execve = process.execve;
      if (typeof execve !== "function") {
        writeReloadMarker({ phase: "failed", pid: process.pid });
        reloading = false;
        return;
      }
      const { command, args } = daemonArgv(sockPath);
      // Daemon-shaped argv (no `-c <sessionId>`): built in core/restart.ts so the
      // spawner's shape and the reload's cannot drift.
      try {
        execve.call(process, command, [command, ...args], process.env as Record<string, string>);
      } catch {
        // Bun throws (ENOENT/EACCES/…) rather than returning on failure, so a
        // bare call left an unhandled rejection: the daemon died without ever
        // writing the `failed` marker clients wait on.
        writeReloadMarker({ phase: "failed", pid: process.pid });
        reloading = false;
        return;
      }
      // execve only RETURNS on failure in some runtimes
      writeReloadMarker({ phase: "failed", pid: process.pid });
      reloading = false;
    })();
  };

  const srv = createServer((sock) => {
    conns++;
    if (idle) clearTimeout(idle);
    const link = new Link(sock, async (msg) => {
      const method = msg.method;
      const servers = msg.servers as Record<string, McpServerConfig> | undefined;
      const declared = Object.keys(servers ?? {});

      if (servers) {
        const names = new Set(declared);
        const prev = declaredByConn.get(sock);
        declaredByConn.set(sock, names);
        // Only a SHRINK triggers pruning: a fresh connection's first
        // declaration must not drop a warm slot another instance is about to
        // claim a moment later.
        if (prev && [...prev].some((n) => !names.has(n))) void reconcile().catch(() => {});
      }

      if (method === "reload") {
        // A reload with nothing new on disk is pure cost: the exec kills the
        // MCP children and every server pays its 30-45 s handshake again. The
        // build id is the file this process runs from (size+mtime), so an
        // unchanged binary means the reload would change nothing. `force`
        // skips the check — the user asked for a restart, or a test wants the
        // mechanics without a rebuilt binary to point at.
        if (msg.force !== true && daemonBuildId() === bootBuild) return { ok: true, reloaded: false, proto: PROTO };
        scheduleReload();
        return { ok: true, reloaded: true, proto: PROTO };
      }

      // Counted so a reload drains instead of cutting a live call off mid-way.
      inflight++;
      try {
        if (method === "catalog") {
          if (!servers) throw new Error("catalog requires the server config");
          await ensure(servers);
          const { mcpCatalog } = await import("./client.ts");
          const full = mcpCatalog();
          // FILTER to what THIS caller declared. The pool holds the union of every
          // instance's servers; without this, a window configured only with
          // `chrome` would advertise `pg` tools because another window had
          // postgres — a tool the model can see but this session never asked for.
          const modern = msg.proto === PROTO;
          const mine: Record<string, McpToolInfo[] | string[]> = {};
          for (const name of declared) {
            if (!full[name]) continue;
            // pre-proto callers expect the legacy bare-name list; modern callers
            // get descriptions (they normalize the legacy shape anyway, so the
            // daemon speaking EITHER old or new to a mixed fleet stays correct)
            mine[name] = modern ? full[name]! : full[name]!.map((t) => t.name);
          }
          return { catalog: mine, proto: PROTO };
        }

        if (method === "status") {
          // NO ensure(): status must answer instantly, not sit behind a cold
          // dial — a just-spawned pool reports "not connected" and the first
          // real call dials on its own anyway.
          const { mcpStatus } = await import("./client.ts");
          return { status: mcpStatus(declared) };
        }

        if (method === "call") {
          await ensure(servers);
          const { mcpRunTool } = await import("./client.ts");
          // `declared` is the authorization list: the daemon holds servers this
          // caller never configured, and it must not run one on request.
          // Progress deltas ride back on this socket as unsolicited messages
          // tagged with the caller's token, so a long call stays visible.
          const progress = typeof msg.progress === "string" ? (msg.progress as string) : undefined;
          const onProgress = progress ? (delta: string) => link.send({ method: "progress", tag: progress, delta }) : undefined;
          const result = await mcpRunTool(
            msg.server as string,
            msg.tool as string,
            msg.arguments,
            declared,
            onProgress,
          );
          return { ...result, proto: PROTO };
        }

        throw new Error(`unknown pool method ${String(method)}`);
      } finally {
        inflight--;
      }
    });
    const done = () => {
      const prev = declaredByConn.get(sock);
      if (prev) {
        declaredByConn.delete(sock);
        if (prev.size) void reconcile().catch(() => {});
      }
      conns--;
      if (conns === 0) armIdle();
    };

    sock.on("close", done);
    sock.on("error", done);
    void link;
  });

  srv.on("error", (e: NodeJS.ErrnoException) => {
    // EADDRINUSE: a concurrent instance won the bind a moment ago and serves
    // this client too. Exiting is the correct outcome, not a failure.
    if (e.code === "EADDRINUSE") process.exit(0);
    throw e;
  });

  await new Promise<void>((resolve) => srv.listen(sockPath, resolve));
  // This process may BE a daemon that just exec'd itself to reload: the marker
  // still says `starting` from the previous life (execve keeps the PID), so
  // flip it to `ready`. Clients waiting on it can stop waiting and connect.
  const reloaded = readReloadMarker();
  if (reloaded && reloaded.pid === process.pid && reloaded.phase === "starting") {
    writeReloadMarker({ pid: reloaded.pid, phase: "ready" });
  }
  armIdle();
  // the listening socket alone keeps this process alive
  await new Promise<void>(() => {});
}

/**
 * Client side: the same single `mcp` tool, routed over the socket. `null` means
 * no pool is reachable, so the caller keeps today's local behaviour.
 */
export async function poolTools(
  servers: Record<string, McpServerConfig>,
): Promise<{ tools: Map<string, Tool>; warnings: string[] } | null> {
  const socketPath = poolSocketPath();
  // No servers, no pool. Without this the empty config hashed to its own socket
  // path and spawned a daemon that answered an empty catalog and was then
  // dropped — 359 ms and a process, for nothing.
  //
  // EXCEPT when this client already holds a link: an empty servers set may be a
  // SHRINK (the last server was removed from config), and the daemon prunes on
  // the declaration it is sent. Returning early here meant the daemon never
  // heard about the shrink and kept the child alive for the socket's life.
  if (!Object.keys(servers).length) {
    const cached = poolLinks.get(socketPath);
    if (cached && !cached.closed) {
      await cached.request({ method: "catalog", servers, proto: PROTO });
    }
    return { tools: new Map(), warnings: [] };
  }

  // The socket is cached inside connectOrSpawn, so both this and warmPool share
  // one connection instead of opening their own and abandoning it.
  const link = await connectOrSpawn(socketPath);
  if (!link) return null;

  const res = (await link.request({ method: "catalog", servers, proto: PROTO })) as
    | { catalog?: Record<string, McpToolInfo[]>; error?: string }
    | undefined;
  if (!res || res.error || !res.catalog) {
    // a failed catalog is not a reusable connection: drop it so the next call
    // redials instead of repeating the same failure forever
    link.sock.destroy();
    poolLinks.delete(socketPath);
    return null;
  }
  const catalog = res.catalog;
  if (!Object.keys(catalog).length) return { tools: new Map(), warnings: [] };

  const { mcpToolDef } = await import("./client.ts");
  const def = mcpToolDef(catalog);
  const tool: Tool = {
    def,
    run: async (args: { server?: string; tool?: string; arguments?: unknown }, ctx?: ToolContext): Promise<ToolResult> => {
      // progress deltas come back as unsolicited messages tagged with our
      // token; emit them live so a long pooled call shows its heartbeat too
      const emit = ctx?.emit && ctx.callId ? ctx.emit : undefined;
      const callId = ctx?.callId;
      const tag = emit ? `p${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}` : undefined;

      // ONE attempt on the current link. The daemon can die mid-session (idle
      // exit, OOM, a kill); a dead link used to mean every later call failed
      // with "pool connection closed" for the life of the process. The caller
      // passes `link`: dead or alive; on a dead link, or a call lost to a
      // dying daemon, drop the cache and reconnect — respawning if needed —
      // then let the caller retry once on the fresh link.
      const attempt = async (live: Link): Promise<ToolResult | "retry"> => {
        // A dead link BEFORE the request is safe to retry: nothing was sent, so
        // the tool cannot have run. A link that dies AFTER the request went out
        // is NOT safe — the daemon may have executed the tool and died before
        // replying (a reload's 30 s drain cuts a longer call), so retrying would
        // run its side effects twice. That case fails honestly instead.
        if (live.closed) return "retry";
        const prevEvent = live.onEvent;
        if (tag) {
          live.onEvent = (msg) => {
            if (msg.method === "progress" && msg.tag === tag && emit && callId) {
              emit({ type: "tool_output", id: callId, delta: String(msg.delta ?? "") });
            }
          };
        }
        try {
          const out = (await live.request({
            method: "call",
            servers,
            server: args?.server,
            tool: args?.tool,
            arguments: args?.arguments,
            ...(tag ? { progress: tag } : {}),
            proto: PROTO,
          })) as (ToolResult & { error?: string }) | undefined;
          if (!out) return fail("error: mcp pool connection closed mid-call — the tool may have run, not retrying");
          if (out.error) return fail(`error: ${out.error}`);
          return { ok: out.ok, output: out.output, ...(out.media ? { media: out.media } : {}) };
        } finally {
          if (tag) live.onEvent = prevEvent;
        }
      };

      let first = await attempt(link);
      if (first !== "retry") return first;
      // the daemon is gone: evict the cached link and reconnect (respawning
      // the daemon if the socket is gone). The call request carries `servers`,
      // so a brand-new daemon dials what THIS caller needs on the spot.
      if (poolLinks.get(socketPath) === link) poolLinks.delete(socketPath);
      try {
        link.sock.destroy();
      } catch {}
      const fresh = await connectOrSpawn(socketPath);
      if (!fresh) return fail("error: mcp pool connection closed");
      const second = await attempt(fresh);
      if (second === "retry") return fail("error: mcp pool connection closed");
      return second;
    },
  };
  return { tools: new Map([[def.name, tool]]), warnings: [] };
}

/**
 * Pooled-mode status for `/mcp`: asks the daemon, which owns the live clients
 * (in shared mode this process holds none). `null` means no pool is reachable.
 */
export async function poolMcpStatus(servers: Record<string, McpServerConfig>): Promise<Record<string, unknown> | null> {
  const link = await connectOrSpawn(poolSocketPath());
  if (!link) return null;
  const res = (await link.request({ method: "status", servers, proto: PROTO })) as { status?: Record<string, unknown>; error?: string } | undefined;
  if (!res || res.error || !res.status) return null;
  return res.status;
}

/** One socket per pool socket path, reused for the life of the process. */
const poolLinks = new Map<string, Link>();

/**
 * Close every cached pool connection.
 *
 * Called from `shutdownTools`. Without it the cached links are REFERENCED
 * handles holding the event loop open, so the process never reaches natural
 * exit — the TUI tears down, prints the resume hint, and then sits there. The
 * sockets are also `unref`'d where created, which makes that impossible even if
 * this is never called; destroying them here is what drops the daemon's
 * connection count so its own idle timer can run.
 */
export function closePool(): void {
  for (const link of poolLinks.values()) {
    try {
      link.sock.destroy();
    } catch {}
  }
  poolLinks.clear();
}

/** Reuse a live pool, else spawn one and wait for its socket. */
async function connectOrSpawn(sockPath: string): Promise<Link | null> {
  // Cache at the source, so BOTH callers share one socket: `poolTools` per turn
  // and `warmPool` at startup. warmPool used to drop the Link on the floor,
  // leaving a connected socket nobody could close.
  const cached = poolLinks.get(sockPath);
  if (cached && !cached.closed) return cached;
  if (cached) poolLinks.delete(sockPath);

  // Reuse first: a daemon that already answers needs no spawn at all, and this
  // is the path a warm pool takes on every turn.
  const hit = await connect(sockPath);
  if (hit) {
    poolLinks.set(sockPath, hit);
    return hit;
  }

  // A daemon may be mid-reload (drain → unlink → execve). Its marker is down
  // before the socket disappears, so a client that finds no socket checks the
  // marker FIRST: waiting for the same daemon to come back beats spawning a
  // second one (whose bind would fail) and beats falling back to local MCP
  // children (58 MiB and a 30-45 s handshake per server).
  const marker = readReloadMarker();
  if (marker && marker.phase === "starting" && pidAlive(marker.pid)) {
    const deadline = Date.now() + RELOAD_WAIT_MS;
    while (Date.now() < deadline) {
      await Bun.sleep(25);
      const c = await connect(sockPath);
      if (c) {
        poolLinks.set(sockPath, c);
        return c;
      }
      // the reload failed (execve threw, or the new binary exited): stop
      // waiting and fall through to the spawn path rather than hang 45 s
      const now = readReloadMarker();
      if (!now || now.phase === "failed" || !pidAlive(now.pid)) break;
    }
  }

  // Under `bun test`, the SDK, or any embedder, `Bun.main` is the embedder's
  // entry — relaunching it with --mcp-pool would start the WRONG program. No
  // pool then, and the caller dials locally exactly as it did before.
  if (!canSelfExec()) return null;

  const { command, args } = selfCommand();
  try {
    const p = Bun.spawn({
      // BOTH halves: from source `command` is bun and `args` is [cli.ts]; dropping
      // either one yielded `exec cli.ts`, which is not executable, and the spawn
      // failed silently into the fallback below.
      // Same shape as daemonArgv() in core/restart.ts (that module is for the
      // reload path; the spawner builds its own argv inline).
      cmd: [command, ...args, POOL_FLAG, sockPath],
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
      env: childEnv(),
    });
    p.unref();
  } catch {
    return null; // cannot relaunch ourselves: the caller dials locally, as before
  }

  const deadline = Date.now() + CONNECT_DEADLINE_MS;
  while (Date.now() < deadline) {
    await Bun.sleep(25);
    const c = await connect(sockPath);
    if (c) {
      poolLinks.set(sockPath, c);
      return c;
    }
  }
  return null;
}

/**
 * Ask the running daemon to swap itself onto the binary on disk.
 *
 * Returns `true` when the daemon ACKed a reload (it drains in the background);
 * `false` when no daemon is reachable OR the binary on disk is the one it is
 * already running (it answers `reloaded: false` rather than paying a needless
 * re-handshake). The daemon execs itself in place, so a caller just needs to
 * reconnect afterwards — `poolTools` retries once on a dead link, which is
 * exactly this path.
 */
export async function poolReload(opts: { force?: boolean } = {}): Promise<boolean> {
  // NEVER spawn a daemon just to reload it: with pooling off, or no servers
  // configured, /reload must not launch one (the "an empty config never starts
  // a daemon" invariant). No daemon running ⇒ nothing to reload.
  const sockPath = poolSocketPath();
  const cached = poolLinks.get(sockPath);
  const link = cached && !cached.closed ? cached : await connect(sockPath);
  if (!link) return false;
  const res = (await link.request({ method: "reload", proto: PROTO, ...(opts.force ? { force: true } : {}) }, 5_000)) as
    | { ok?: boolean; reloaded?: boolean }
    | undefined;
  return res?.ok === true && res.reloaded === true;
}

/**
 * Start the pool now, without waiting for it: called from every startup mode
 * (TUI, --acp, -p) so the first turn does not pay the dial.
 *
 * Deliberately fire-and-forget and silent: startup must not block on a 30-45 s
 * MCP handshake, and a pool that fails to start must leave the caller falling
 * back to a local dial exactly as if this had never been called.
 */
export function warmPool(servers: Record<string, McpServerConfig>, enabled: boolean | undefined): void {
  if (enabled === false || !Object.keys(servers).length) return;
  void connectOrSpawn(poolSocketPath()).catch(() => {});
}

function connect(sockPath: string): Promise<Link | null> {
  return new Promise((resolve) => {
    const sock = netConnect(sockPath);
    // `unref` so a cached pool socket never keeps the process alive on its own.
    // A connected socket is a referenced handle; without this the TUI could
    // finish tearing down and still never reach natural exit, because one live
    // socket remained in the event loop. I/O still works — unref only affects
    // keep-alive, and during a session stdin and the frame timer hold the loop.
    (sock as unknown as { unref?: () => void }).unref?.();
    let settled = false;
    sock.once("connect", () => {
      settled = true;
      resolve(new Link(sock));
    });
    sock.once("error", () => {
      sock.destroy();
      if (!settled) resolve(null);
    });
  });
}
