/**
 * The session OWNER daemon: one process per machine (per FOX_AGENT_HOME) that
 * owns a `TurnOwner` and runs turns for whichever client asks.
 *
 * Phase 2 of PLAN-single-owner.md. A unix-socket server speaking the same NDJSON
 * `Link` the MCP pool uses, holding one `TurnOwner` instance (steer.ts) and
 * driving `runTurnCore` through it. A turn is keyed by a client-chosen `turnId`,
 * and its events are BROADCAST to every connection subscribed to that session —
 * that is what makes two windows render one turn live.
 *
 * Why a daemon at all: without one every fox process has its own steer state
 * and needs a cross-process lock to keep two writers from interleaving one
 * session's transcript. Once one process owns every turn, that state is
 * in-process state and no lock is needed at all.
 *
 * Spawn: on demand, same shape as the MCP pool — the client probes for an
 * answering socket first so a live daemon is never displaced, and a socket file
 * left by a SIGKILL is replaced. No idle exit: the owner is meant to be always on.
 */
import { createServer, type Socket } from "node:net";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { agentHome } from "../core/paths.ts";
import { Link, socketAnswers } from "../core/ipc.ts";
import { OWNER_FLAG, ownerDaemonArgv } from "../core/restart.ts";
import { daemonBuildId, readReloadMarker, writeReloadMarker } from "../core/daemonbuild.ts";
import { TurnOwner, type SessionHost } from "../loop/steer.ts";
import type { UiBridge, UiStep } from "../core/ui.ts";
import { runTurnCore } from "../loop/turn.ts";
import { sessionTeardown } from "../tools/index.ts";
import type { Config } from "../core/config.ts";
import type { ProviderConfig } from "../providers/types.ts";

/** argv flag that starts the owner daemon. Defined in core/restart.ts (where
 * `ownerDaemonArgv` builds the reload argv; defining it here would be a cycle)
 * and re-exported so the spawner and the reload cannot disagree. */
export { OWNER_FLAG };

/** The owner's socket. One fixed name — the owner is per FOX_AGENT_HOME. */
export function ownerSocketPath(): string {
  return join(agentHome(), "owner.sock");
}

/**
 * Marker name (→ `<agentHome>/owner.reload`) written while the owner swaps
 * binaries (drain → unlink → execve) — the same protocol the MCP pool speaks,
 * on its own file because the two daemons reload independently.
 */
const OWNER_RELOAD_MARKER = "owner";

/** How long a reload lets in-flight turns finish before it execs anyway. */
const RELOAD_DRAIN_MS = 30_000;

/**
 * Wire protocol version: a client/binary mismatch must be told, not misread.
 *
 * Still 1 after `reload` and `ping.build` were added: the change is additive.
 * An old daemon ignores the unknown `build` field and refuses `reload` with a
 * clear "unknown owner method" error (the client treats that as "cannot
 * reload", not as a broken socket), so a new client can still USE an old
 * owner — and bumping here would turn every binary upgrade into the very
 * "restart both" refusal the reload exists to avoid.
 */
export const OWNER_PROTO = 1;

/** One connected client: the channel plus what it subscribed to. */
interface Conn {
  link: Link;
  sock: Socket;
  /** sessions this client asked to receive live events for */
  sessions: Set<string>;
}

export async function runOwnerDaemon(sockPath: string): Promise<void> {
  // Never displace a live owner: probe for an answer, don't just trust the file.
  if (await socketAnswers(sockPath)) process.exit(0);
  try {
    if (existsSync(sockPath)) rmSync(sockPath, { force: true });
  } catch {}

  const owner = new TurnOwner();
  const conns = new Set<Conn>();
  /** sessionId -> connections that want every turn event on that session */
  const subs = new Map<string, Set<Conn>>();
  /** sessionId -> the connection whose `attach` installed the current host */
  const hostOwner = new Map<string, Conn>();

  /**
   * A UiBridge backed by the connection that asked for the turn: a tool's
   * question becomes a `ui` REQUEST on that client's link, answered by the
   * client's own wizard. This is what keeps `question` working when the turn
   * runs here instead of in the TUI's process.
   *
   * Only built when the client declared a bridge (`ui: true`). Without one the
   * bridge is undefined and the tool takes its headless path, exactly as before.
   */
  const remoteUi = (conn: Conn, sessionId: string): UiBridge | undefined => {
    const ask = async (op: string, title: string, extra: Record<string, unknown>): Promise<unknown> => {
      // Bounded: a client that never answers (a wedged window, a front end
      // that forgot its bridge) must not pin the turn forever. A timeout is a
      // cancel, the same answer as a dismissed wizard.
      const res = (await conn.link.request({ method: "ui", sessionId, op, title, ...extra }, 600_000)) as
        | { ok?: boolean; value?: unknown }
        | { error?: string }
        | undefined;
      if (!res) return undefined;
      // A refusal (the client's bridge was detached, or it has no bridge for
      // this session) comes back as `{ error }`; treat it like a cancel.
      if ("error" in res && typeof res.error === "string") return undefined;
      if ("ok" in res && res.ok === true) return res.value;
      return undefined;
    };
    return {
      select: async (title, options, opts) =>
        (await ask("select", title, { options, ...(opts ? { opts } : {}) })) as string | undefined,
      input: async (title, opts) =>
        (await ask("input", title, opts ? { opts } : {})) as string | undefined,
      wizard: async (title, steps) =>
        (await ask("wizard", title, { steps: steps as UiStep[] })) as Record<string, string> | undefined,
    };
  };

  const subscribe = (conn: Conn, sessionId: string) => {
    conn.sessions.add(sessionId);
    let set = subs.get(sessionId);
    if (!set) subs.set(sessionId, (set = new Set()));
    set.add(conn);
  };

  /** Broadcast one turn event to every subscriber of the session (and the asker). */
  const publish = (sessionId: string, payload: Record<string, unknown>, asker?: Conn) => {
    for (const c of subs.get(sessionId) ?? []) c.link.notify({ sessionId, ...payload });
    // the client that asked for the turn sees its own events even if it never
    // subscribed (a one-shot `-p` run has no reason to subscribe first)
    if (asker && !subs.get(sessionId)?.has(asker)) asker.link.notify({ sessionId, ...payload });
  };

  // The steer queue is process memory, so a window cannot read it from SQLite;
  // whenever it changes shape (a steer pushed, a turn claiming it) the new
  // queue is PUSHED to every subscriber. Without this a dock that drew
  // "steering 1/1" kept the row after the text had already been delivered —
  // it only cleared on a poll the TUI does not run for a session it created or
  // switched to (peekRefresh lives in the boot-time mirror timer).
  owner.onSteerChange = (sessionId, steers) => publish(sessionId, { type: "steers", steers });


  // A reload drains both: requests being handled right now (`inflight`) and
  // turns running on the owner (`activeTurns`, whether a client asked for them
  // or core dispatched a steered one). The execve waits for both to reach 0 or
  // for RELOAD_DRAIN_MS, whichever comes first.
  let inflight = 0;
  let activeTurns = 0;
  let reloading = false;
  // The build this process booted with — a reload that sees the same id would
  // exec onto identical code, so it answers `reloaded: false` unless forced.
  const bootBuild = daemonBuildId();

  /**
   * Swap this owner onto the binary on disk: mark, drain, unlink, execve.
   *
   * The marker goes down FIRST so a client that finds the socket gone waits for
   * the reload instead of spawning a second owner (whose bind would fail and
   * whose start would race the swap). Then drain: requests and turns already
   * running get RELOAD_DRAIN_MS to finish, and the exec goes ahead without them
   * afterwards — a turn cut off there loses its turn state (the TurnOwner's
   * attached hosts and steer queues are process memory, not SQLite, so they
   * are gone after an exec no matter when it happens; only the rows already
   * appended survive). That is the accepted cost of an in-place swap.
   *
   * MCP and LSP are deliberately NOT touched: they are process-wide and belong
   * to the MCP pool daemon (`mcp/pool.ts`), which reloads on its own terms.
   *
   * execve keeps the PID, so the marker's pid stays valid across the swap and
   * the new process (same runOwnerDaemon) rewrites the phase to `ready`.
   */
  const scheduleReload = () => {
    if (reloading) return;
    reloading = true;
    writeReloadMarker(OWNER_RELOAD_MARKER, { phase: "starting", pid: process.pid });
    void (async () => {
      // One macrotask before anything is torn down: the reload ACK is written
      // by the request loop AFTER this function returns, and an immediate
      // unlink + execve would cut it off — the client would see a closed link
      // instead of `reloaded: true`. (The pool is saved from this by awaiting
      // closeMcpAwait; the owner has nothing to close, so it yields explicitly.)
      await Bun.sleep(25);
      // Take the socket path away from NEW clients for the length of the swap.
      // Existing connections keep their fds (an unlink does not close them), so
      // in-flight turns still stream while draining — but a fresh dial fails
      // and reads the `starting` marker instead of landing on a daemon that is
      // about to be replaced under it.
      try {
        rmSync(sockPath, { force: true });
      } catch {}
      const deadline = Date.now() + RELOAD_DRAIN_MS;
      while ((inflight > 0 || activeTurns > 0) && Date.now() < deadline) await Bun.sleep(25);
      try {
        srv.close();
      } catch {}
      // A reload that could not happen leaves this process with no listen
      // socket at all, so there is nothing left for it to serve: write the
      // marker clients poll on and exit, and the next client spawns a fresh
      // owner rather than talking to a zombie.
      const fail = () => {
        writeReloadMarker(OWNER_RELOAD_MARKER, { phase: "failed", pid: process.pid });
        setTimeout(() => process.exit(1), 10);
      };
      const execve = process.execve;
      if (typeof execve !== "function") {
        fail();
        return;
      }
      const { command, args } = ownerDaemonArgv(sockPath);
      // Daemon-shaped argv (no `-c <sessionId>`): built in core/restart.ts so the
      // spawner's shape and the reload's cannot drift.
      try {
        execve.call(process, command, [command, ...args], process.env as Record<string, string>);
      } catch {
        // Bun throws (ENOENT/EACCES/…) rather than returning on failure, so a
        // bare call left an unhandled rejection: the daemon died without ever
        // writing the `failed` marker clients wait on.
        fail();
        return;
      }
      // execve only RETURNS on failure in some runtimes
      fail();
    })();
  };

  const srv = createServer((sock) => {
    // `srv` is assigned below; scheduleReload only runs once a request arrives,
    // long after the server exists.
    const link = new Link(sock, async (msg) => {
      const method = String(msg.method ?? "");
      const sessionId = typeof msg.sessionId === "string" ? msg.sessionId : "";

      if (method === "ping") {
        // `build` is the identity of the code THIS process actually booted —
        // `bootBuild`, not a fresh daemonBuildId(): after a rebuild the files on
        // disk are new while this process still runs the old code, and a fresh
        // id would claim the swap had already happened. A client compares it
        // with the build on disk and asks for a reload when they differ — the
        // upgrade path without a manual pkill.
        return { ok: true, pid: process.pid, proto: OWNER_PROTO, build: bootBuild };
      }

      if (method === "reload") {
        // Parity with the MCP pool: an unchanged build id is a no-op unless
        // forced. The exec drops every attached host and steer queue in the
        // TurnOwner (they live only in this process); a turn that is still
        // running past RELOAD_DRAIN_MS is cut off lost — its rows already
        // written stay in SQLite, but it never reaches `done`. The plan treats
        // the owner as the source of truth for live turns and a reload as a
        // deliberate interruption, so losing them is the accepted cost.
        if (msg.force !== true && daemonBuildId() === bootBuild) {
          return { ok: true, reloaded: false, proto: OWNER_PROTO };
        }
        scheduleReload();
        return { ok: true, reloaded: true, proto: OWNER_PROTO };
      }

      // Counted so a reload drains instead of cutting a live request off.
      inflight++;
      try {
        if (method === "subscribe") {
          if (sessionId) subscribe(conn, sessionId);
          return { ok: true };
        }

        if (method === "unsubscribe") {
          conn.sessions.delete(sessionId);
          subs.get(sessionId)?.delete(conn);
          return { ok: true };
        }

        if (method === "turn") {
          const turnId = String(msg.turnId ?? "");
          const text = String(msg.text ?? "");
          const provider = msg.provider as ProviderConfig | undefined;
          const config = msg.config as Config | undefined;
          if (!turnId || !sessionId || !provider) throw new Error("turn requires turnId, sessionId and provider");
          if (owner.turnRunning(sessionId)) throw new Error("a turn is already running for this session");
          const ctl = new AbortController();
          // The owner's abortTurn() reads this map; runTurnCore itself never
          // registers a controller — whoever starts a turn must.
          owner.adoptTurnController(sessionId, ctl);
          subscribe(conn, sessionId);
          void (async () => {
            let reason = "error";
            activeTurns++;
            try {
              for await (const ev of runTurnCore(sessionId, provider, text, ctl.signal, {
                owner,
                config,
                // a client ships only its config; the per-turn knobs the facade
                // normally copies out of it are derived here so a routed turn
                // behaves exactly like the in-process one it replaced
                maxSteps: config?.maxSteps,
                retryLimit: config?.retryLimit,
                compactWarnAt: config?.compactWarnAt,
                compactCtxOnlyAt: config?.compactCtxOnlyAt,
                projectInstructions: config?.projectInstructions,
                excludeTools: Array.isArray(msg.excludeTools) ? (msg.excludeTools as string[]) : undefined,
                ui: msg.ui === true ? remoteUi(conn, sessionId) : undefined,
                source: typeof msg.source === "string" ? (msg.source as string) : "owner",
                lockKind: typeof msg.lockKind === "string" ? (msg.lockKind as string) : undefined,
                ...(typeof msg.continuationParentId === "string"
                  ? { continuationParentId: msg.continuationParentId }
                  : {}),
              })) {
                if (ev.type === "done") reason = ev.reason;
                publish(sessionId, { type: "event", turnId, event: ev }, conn);
              }
            } catch (e) {
              reason = `error ${(e as Error).message ?? e}`;
              publish(sessionId, { type: "error", turnId, message: reason }, conn);
            } finally {
              activeTurns--;
              publish(sessionId, { type: "turn_end", turnId, reason }, conn);
            }
          })();
          return { ok: true, proto: OWNER_PROTO };
        }

        if (method === "abort") return { ok: owner.abortTurn(sessionId, "cancelled") };

        if (method === "steer") {
          owner.steer(sessionId, String(msg.text ?? ""));
          return { ok: true };
        }

        if (method === "peek") return { steers: owner.peekSteer(sessionId) };

        if (method === "running") return { running: owner.turnRunning(sessionId) };

        if (method === "attach") {
          // A client that wants steered/continuation turns streamed to it: the
          // host's sink forwards every turn event to every subscriber, so a
          // steered turn started by core is visible to ALL windows on the session.
          const provider = msg.provider as ProviderConfig | undefined;
          if (!provider) throw new Error("attach requires provider");
          const host: SessionHost = {
            provider: () => provider,
            config: () => msg.config as Config | undefined,
            excludeTools: Array.isArray(msg.excludeTools) ? (msg.excludeTools as string[]) : undefined,
            ui: msg.ui === true ? remoteUi(conn, sessionId) : undefined,
            sink: (ev) => publish(sessionId, { type: "event", event: ev }),
            // A steered turn started by core counts toward the reload drain
            // exactly like one a client asked for.
            onTurnStart: () => {
              activeTurns++;
            },
            onTurnEnd: () => {
              activeTurns--;
            },
          };
          owner.attachHost(sessionId, host);
          hostOwner.set(sessionId, conn);
          subscribe(conn, sessionId);
          return { ok: true };
        }

        if (method === "detach") {
          // Only the connection that OWNS the host may detach it. Two windows
          // can be attached to one session; the later attach wins the host,
          // and the earlier window switching away must not tear the newer
          // window's host down under it.
          if (hostOwner.get(sessionId) === conn) {
            owner.detachHost(sessionId);
            hostOwner.delete(sessionId);
          }
          conn.sessions.delete(sessionId);
          subs.get(sessionId)?.delete(conn);
          if (subs.get(sessionId)?.size === 0) subs.delete(sessionId);
          return { ok: true };
        }

        if (method === "sessionEnd") {
          // Only the session-scoped cleanup (plugin hooks, pty/tmux, repl).
          // MCP and LSP are process-wide singletons: closing them here would take
          // every other session's tools down with it.
          await sessionTeardown(sessionId);
          return { ok: true };
        }

        if (method === "release") {
          return { left: owner.releaseSteer(sessionId) };
        }

        if (method === "shutdown") {
          setTimeout(() => process.exit(0), 10);
          return { ok: true };
        }

        throw new Error(`unknown owner method ${method}`);
      } finally {
        inflight--;
      }
    });
    const conn: Conn = { link, sock, sessions: new Set() };
    conns.add(conn);

    const drop = () => {
      conns.delete(conn);
      for (const s of conn.sessions) {
        subs.get(s)?.delete(conn);
        if (subs.get(s)?.size === 0) subs.delete(s);
      }
      conn.sessions.clear();
      // A client that dies while it owns a session's host must not leave the
      // owner rendering into a dead socket — a steered turn would pump into
      // nothing and the queue would never drain. Detach so the next client's
      // `attach` takes over cleanly.
      for (const [s, ownerConn] of hostOwner) {
        if (ownerConn === conn) {
          owner.detachHost(s);
          hostOwner.delete(s);
        }
      }
    };
    sock.on("close", drop);
    sock.on("error", drop);
  });

  await new Promise<void>((resolve, reject) => {
    srv.once("error", (e: NodeJS.ErrnoException) => {
      // lost the bind race to a concurrent owner: that one serves this client too
      if (e.code === "EADDRINUSE") process.exit(0);
      reject(e);
    });
    srv.listen(sockPath, resolve);
  });

  // This process may BE an owner that just exec'd itself to reload: the marker
  // still says `starting` from the previous life (execve keeps the PID), so
  // flip it to `ready`. Clients waiting on it can stop waiting and connect.
  const reloaded = readReloadMarker(OWNER_RELOAD_MARKER);
  if (reloaded && reloaded.pid === process.pid && reloaded.phase === "starting") {
    writeReloadMarker(OWNER_RELOAD_MARKER, { pid: reloaded.pid, phase: "ready" });
  }

  // A signal that shuts the daemon down cleanly (tests, a user killing it).
  for (const sig of ["SIGTERM", "SIGINT"] as const) {
    process.on(sig, () => process.exit(0));
  }
  // Keep the process alive (the server does that) and let callers await run.
  await new Promise<void>(() => {});
}
