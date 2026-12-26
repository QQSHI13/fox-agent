/**
 * The MCP children: hosted inside the session owner daemon (`owner/daemon.ts`).
 *
 * `buildRegistry` runs per turn (`loop/turn.ts`), so before the pool every fox
 * process dialed its own MCP children: N TUI windows, a `--acp` server and each
 * `task` subagent meant N chrome-devtools stacks. Measured on this machine: a
 * second instance on the same Chrome profile costs +327 MiB of *private* memory
 * and a 30-45 s cold start, while the TUI front-end it serves is ~5 MiB. The
 * children are the part worth sharing, not the loop.
 *
 * They live in the ONE owner daemon, which already owns every turn. There is no
 * second socket, no second reload, no second marker: the owner routes its
 * `mcp*` methods here (`isMcpMethod`), and a turn the daemon runs itself
 * reaches the children directly (`setLocalMcpHost`).
 *
 * The daemon holds every server any window declared, keyed by SERVER NAME, and
 * dials incrementally — so two configs that both name `chrome` share one child
 * instead of spawning two. Each caller still only SEES the servers its own
 * config declares: the catalog is filtered, and `call` authorises against the
 * requesting connection's declaration, so a window with `[mcpServers.chrome]`
 * never gets `pg` tools appearing because another window configured postgres.
 */
import type { McpServerConfig } from "../core/config.ts";
import type { Tool, ToolContext, ToolResult } from "../core/tool.ts";
import { fail } from "../core/tool.ts";
import type { Link } from "../core/ipc.ts";
import type { McpToolInfo } from "./client.ts";

/** A single MCP call can legitimately take minutes (a browser navigation). */
const CALL_TIMEOUT_MS = 15 * 60_000;

/** No connection for this long: reap the children. The daemon itself stays. */
const IDLE_CLOSE_MS = 10 * 60_000;

/** The methods the owner daemon routes to this module. */
const METHODS = new Set(["mcpCatalog", "mcpCall", "mcpStatus", "mcpDeclare"]);

export function isMcpMethod(method: string): boolean {
  return METHODS.has(method);
}

/**
 * The daemon side: the children and the per-connection declarations.
 *
 * `handle` answers one `mcp*` request; `dropConn` forgets a closed client's
 * declaration (and prunes servers nobody declares any more); `tools` is the
 * in-process face a turn the daemon runs itself uses, with no socket in it.
 */
export interface McpHost {
  handle(
    connKey: string,
    msg: Record<string, unknown>,
    send: (m: Record<string, unknown>) => void,
  ): Promise<unknown>;
  /** A request's config: this connection's WHOLE server set, not a delta. */
  declare(connKey: string, servers: Record<string, McpServerConfig> | undefined): void;
  dropConn(connKey: string): void;
  /** Close every child (reload, idle). Bounded per server by the client's own timeout. */
  close(): Promise<void>;
  /** The `mcp` tool for a turn running in THIS process (the daemon's own turns). */
  tools(
    servers: Record<string, McpServerConfig>,
  ): Promise<{ tools: Map<string, Tool>; warnings: string[] }>;
}

export function createMcpHost(): McpHost {
  // What each live connection last declared. Every request carrying `servers`
  // states the caller's WHOLE config, so the union of these sets is exactly
  // what the daemon is allowed to hold. Without this a server deleted from a
  // config kept its slot, child and tools until the daemon exited.
  const declaredByConn = new Map<string, Set<string>>();

  // Slot mutations are serialized: add and remove both rewrite the slot map and
  // rebuild the tool face, and a remove landing mid-dial would orphan the child
  // that add just spawned.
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
   * Drop slots no live connection declares any more.
   *
   * Keeps every slot when NO live connection declares anything: that is the
   * last-caller-disconnected case (or a bare probe), where the children stay
   * warm and the idle timer is what reaps them.
   */
  const reconcile = () =>
    serialize(async () => {
      const { mcpRemoveServers, mcpStatus } = await import("./client.ts");
      if (!declaredByConn.size) return;
      const live = new Set<string>();
      for (const names of declaredByConn.values()) for (const n of names) live.add(n);
      const stale = Object.keys(mcpStatus()).filter((n) => !live.has(n));
      if (stale.length) await mcpRemoveServers(stale);
    });

  /**
   * Record a connection's declaration, pruning on shrink.
   *
   * Only a SHRINK triggers pruning: a fresh connection's first declaration must
   * not drop a warm slot another window is about to claim a moment later. An
   * empty set with no earlier declaration is not a declaration at all — a window
   * with no MCP servers never says anything (a server-less window must not be
   * able to prune everything by connecting).
   */
  const declare = (
    connKey: string,
    servers: Record<string, McpServerConfig> | undefined,
  ): void => {
    if (!servers) return;
    const names = new Set(Object.keys(servers));
    const prev = declaredByConn.get(connKey);
    if (!prev && !names.size) return;
    declaredByConn.set(connKey, names);
    if (prev && [...prev].some((n) => !names.has(n)))
      void reconcile().catch(() => {});
  };

  /**
   * Bring the children up to the union of every config seen so far.
   *
   * INCREMENTAL on purpose: `mcpAddServers` dials only what is genuinely new or
   * changed, so a `chrome` bridge already running for one window is not
   * re-dialed because another window mentions postgres.
   */
  const ensure = (
    servers: Record<string, McpServerConfig> | undefined,
  ): Promise<void> => {
    if (!servers || !Object.keys(servers).length) return Promise.resolve();
    return serialize(async () => {
      const { mcpAddServers } = await import("./client.ts");
      for (const w of await mcpAddServers(servers))
        process.stderr.write(`fox-agent: ${w}\n`);
    });
  };

  /** Dial what is new, then return the catalog of ONLY `declared`. */
  const catalogFor = async (
    declared: readonly string[],
    servers: Record<string, McpServerConfig> | undefined,
  ): Promise<Record<string, McpToolInfo[]>> => {
    await ensure(servers);
    const { mcpCatalog } = await import("./client.ts");
    const full = mcpCatalog();
    const mine: Record<string, McpToolInfo[]> = {};
    for (const name of declared) if (full[name]) mine[name] = full[name]!;
    return mine;
  };

  const handle = async (
    connKey: string,
    msg: Record<string, unknown>,
    send: (m: Record<string, unknown>) => void,
  ): Promise<unknown> => {
    const method = String(msg.method ?? "");
    const servers = msg.servers as Record<string, McpServerConfig> | undefined;
    const declared = Object.keys(servers ?? {});
    if (servers) declare(connKey, servers);

    if (method === "mcpDeclare") return { ok: true };

    if (method === "mcpCatalog") {
      if (!servers) throw new Error("mcpCatalog requires the server config");
      return { catalog: await catalogFor(declared, servers) };
    }

    if (method === "mcpStatus") {
      // NO ensure(): status must answer instantly, not sit behind a cold dial
      const { mcpStatus } = await import("./client.ts");
      return { status: mcpStatus(declared) };
    }

    if (method === "mcpCall") {
      await ensure(servers);
      const { mcpRunTool } = await import("./client.ts");
      // Progress deltas ride back on the caller's socket as unsolicited
      // messages tagged with its token, so a long call stays visible.
      const progress =
        typeof msg.progress === "string" ? (msg.progress as string) : undefined;
      const onProgress = progress
        ? (delta: string) => send({ method: "mcpProgress", tag: progress, delta })
        : undefined;
      return mcpRunTool(
        String(msg.server ?? ""),
        String(msg.tool ?? ""),
        msg.arguments,
        declared,
        onProgress,
      );
    }

    throw new Error(`unknown mcp method ${method}`);
  };

  const tools = async (
    servers: Record<string, McpServerConfig>,
  ): Promise<{ tools: Map<string, Tool>; warnings: string[] }> => {
    const declared = Object.keys(servers);
    const catalog = await catalogFor(declared, servers);
    if (!Object.keys(catalog).length)
      return { tools: new Map(), warnings: [] };
    const { mcpToolDef, mcpRunTool } = await import("./client.ts");
    const def = mcpToolDef(catalog);
    const tool: Tool = {
      def,
      run: async (
        args: { server?: string; tool?: string; arguments?: unknown },
        ctx?: ToolContext,
      ): Promise<ToolResult> => {
        const emit = ctx?.emit && ctx.callId ? ctx.emit : undefined;
        const callId = ctx?.callId;
        return mcpRunTool(
          String(args?.server ?? ""),
          String(args?.tool ?? ""),
          args?.arguments,
          declared,
          emit && callId
            ? (delta: string) =>
                emit({ type: "tool_output", id: callId, delta })
            : undefined,
        );
      },
    };
    return { tools: new Map([[def.name, tool]]), warnings: [] };
  };

  return {
    handle,
    declare,
    dropConn: (connKey: string) => {
      const prev = declaredByConn.get(connKey);
      if (!prev) return;
      declaredByConn.delete(connKey);
      if (prev.size) void reconcile().catch(() => {});
    },
    close: async () => {
      const { closeMcpAwait } = await import("./client.ts");
      await closeMcpAwait();
    },
    tools,
  };
}

/**
 * The host this process IS, when it is the owner daemon: `buildRegistry` runs
 * inside a daemon-run turn and reaches the children directly instead of
 * dialling its own socket. Null in every client process.
 */
let localHost: McpHost | null = null;
let localIdle: ReturnType<typeof setTimeout> | undefined;

export function setLocalMcpHost(host: McpHost | null): void {
  localHost = host;
}

/**
 * Mark the host busy/idle so the children are reaped after IDLE_CLOSE_MS with
 * no window connected — the old pool daemon's idle exit, minus the exit.
 */
export function touchMcpIdle(): void {
  if (!localHost) return;
  if (localIdle) clearTimeout(localIdle);
  localIdle = setTimeout(() => {
    void localHost?.close().catch(() => {});
  }, IDLE_CLOSE_MS);
  localIdle.unref?.();
}

export function cancelMcpIdle(): void {
  if (localIdle) clearTimeout(localIdle);
  localIdle = undefined;
}

// ---- client side -----------------------------------------------------------

/**
 * The single `mcp` tool for this turn's config, backed by the daemon's
 * children. `null` means no owner is reachable, so the caller keeps the local
 * per-process behaviour (`mcpTools`).
 */
export async function poolTools(
  servers: Record<string, McpServerConfig>,
): Promise<{ tools: Map<string, Tool>; warnings: string[] } | null> {
  // Inside the owner daemon a turn's registry build reaches the children
  // directly — no socket to itself, and no self-connection counted as a client.
  if (localHost) return localHost.tools(servers);

  // No servers: nothing to ask for, and an empty config must never start a
  // daemon. EXCEPT when a link is already live: an empty set may be a SHRINK
  // (the last server was removed from config), which the daemon prunes on.
  if (!Object.keys(servers).length) {
    const live = await liveOwnerLink();
    if (live)
      await live
        .request({ method: "mcpDeclare", servers }, CALL_TIMEOUT_MS)
        .catch(() => {});
    return { tools: new Map(), warnings: [] };
  }

  const { connectOrSpawnOwner } = await import("../owner/client.ts");
  const link = await connectOrSpawnOwner();
  if (!link) return null;

  const res = (await link.request(
    { method: "mcpCatalog", servers },
    CALL_TIMEOUT_MS,
  )) as { catalog?: Record<string, McpToolInfo[]>; error?: string } | undefined;
  // A failed catalog is not a reusable connection for THIS call, but the link
  // is the shared owner link (turns, subscriptions ride it too): never destroy
  // it here — the next call dials again on its own.
  if (!res || res.error || !res.catalog) return null;
  const catalog = res.catalog;
  if (!Object.keys(catalog).length) return { tools: new Map(), warnings: [] };

  const { mcpToolDef } = await import("./client.ts");
  const def = mcpToolDef(catalog);
  const tool: Tool = {
    def,
    run: async (
      args: { server?: string; tool?: string; arguments?: unknown },
      ctx?: ToolContext,
    ): Promise<ToolResult> => {
      // progress deltas come back as unsolicited messages tagged with our token
      const emit = ctx?.emit && ctx.callId ? ctx.emit : undefined;
      const callId = ctx?.callId;
      const tag = emit
        ? `p${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`
        : undefined;

      // ONE attempt on the current link. The daemon can die mid-session (a
      // kill, an OOM, a reload); a dead link before the request is safe to
      // retry — nothing was sent, so the tool cannot have run. A link that dies
      // AFTER the request went out is NOT safe: the daemon may have executed
      // the tool and died before replying, so retrying would run its side
      // effects twice. That case fails honestly instead.
      const attempt = async (live: Link): Promise<ToolResult | "retry"> => {
        if (live.closed) return "retry";
        const prevEvent = live.onEvent;
        const onEvent = tag
          ? (msg: Record<string, unknown>) => {
              prevEvent?.(msg);
              if (
                msg.method === "mcpProgress" &&
                msg.tag === tag &&
                emit &&
                callId
              ) {
                emit({
                  type: "tool_output",
                  id: callId,
                  delta: String(msg.delta ?? ""),
                });
              }
            }
          : undefined;
        // CHAINED, never replacing: the same link carries turn events and the
        // session subscription. A second handler that overwrote onEvent would
        // silently stop the window streaming.
        if (onEvent) live.onEvent = onEvent;
        try {
          const out = (await live.request(
            {
              method: "mcpCall",
              servers,
              server: args?.server,
              tool: args?.tool,
              arguments: args?.arguments,
              ...(tag ? { progress: tag } : {}),
            },
            CALL_TIMEOUT_MS,
          )) as (ToolResult & { error?: string }) | undefined;
          if (!out)
            return fail(
              "error: mcp daemon connection closed mid-call — the tool may have run, not retrying",
            );
          if (out.error) return fail(`error: ${out.error}`);
          return {
            ok: out.ok,
            output: out.output,
            ...(out.media ? { media: out.media } : {}),
          };
        } finally {
          if (onEvent && live.onEvent === onEvent) live.onEvent = prevEvent;
        }
      };

      const first = await attempt(link);
      if (first !== "retry") return first;
      // the daemon is gone: reconnect (respawning it if needed). The call
      // request carries `servers`, so a fresh daemon dials what THIS caller
      // needs on the spot.
      try {
        link.sock.destroy();
      } catch {}
      const { connectOrSpawnOwner } = await import("../owner/client.ts");
      const fresh = await connectOrSpawnOwner();
      if (!fresh) return fail("error: mcp daemon connection closed");
      const second = await attempt(fresh);
      if (second === "retry") return fail("error: mcp daemon connection closed");
      return second;
    },
  };
  return { tools: new Map([[def.name, tool]]), warnings: [] };
}

/**
 * Status for `/mcp`: the live view the daemon holds. `null` when no owner is
 * answering — and deliberately never SPAWNS one (a status print must not start a
 * daemon, and a cold dial can take 30-45 s).
 */
export async function poolMcpStatus(
  servers: Record<string, McpServerConfig>,
): Promise<Record<string, unknown> | null> {
  const link = await liveOwnerLink();
  if (!link) return null;
  const res = (await link.request(
    { method: "mcpStatus", servers },
    CALL_TIMEOUT_MS,
  )) as { status?: Record<string, unknown>; error?: string } | undefined;
  if (!res || res.error || !res.status) return null;
  return res.status;
}

/**
 * Tell the running daemon this window's current `[mcpServers.*]`, so a server
 * removed from config is pruned now and the next turn pays no declaration.
 * Never spawns a daemon: with nothing running there is nothing to declare.
 */
export async function declareMcp(
  servers: Record<string, McpServerConfig>,
): Promise<void> {
  const link = await liveOwnerLink();
  if (!link) return;
  await link.request({ method: "mcpDeclare", servers }, CALL_TIMEOUT_MS);
}

/** The live owner link if one answers right now, WITHOUT spawning anything. */
async function liveOwnerLink(): Promise<Link | null> {
  // dynamic: owner/client.ts imports owner/daemon.ts, which imports the tool
  // registry this module belongs to — a static edge would be a cycle.
  const { liveOwnerLink: live } = await import("../owner/client.ts");
  return live();
}

/**
 * Start the daemon now, without waiting for it, and hand it this window's
 * servers: called from every startup mode (TUI, --acp, -p) so the first turn
 * does not pay the dial.
 *
 * Deliberately fire-and-forget and silent: startup must not block on a 30-45 s
 * MCP handshake, and a daemon that fails to start must leave the caller falling
 * back to a local dial exactly as if this had never been called.
 */
export function warmPool(
  servers: Record<string, McpServerConfig>,
  enabled: boolean | undefined,
): void {
  if (enabled === false || !Object.keys(servers).length) return;
  void (async () => {
    const { connectOrSpawnOwner } = await import("../owner/client.ts");
    const link = await connectOrSpawnOwner();
    await link?.request({ method: "mcpDeclare", servers }, CALL_TIMEOUT_MS);
  })().catch(() => {});
}
