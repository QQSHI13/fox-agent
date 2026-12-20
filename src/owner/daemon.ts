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
 * Why a daemon at all: today every fox process has its own module-level steer
 * state and a PID-file lock (`store/lock.ts`) to keep two writers from
 * interleaving one session's transcript. Once one process owns every turn, that
 * state is in-process state and the lock has nothing left to arbitrate.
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
import { TurnOwner, type SessionHost } from "../loop/steer.ts";
import { runTurnCore } from "../loop/turn.ts";
import { sessionTeardown } from "../tools/index.ts";
import type { AgentEvent } from "../core/events.ts";
import type { Config } from "../core/config.ts";
import type { ProviderConfig } from "../providers/types.ts";

/** argv flag that starts the owner daemon (spawner and reload agree on it). */
export const OWNER_FLAG = "--owner-daemon";

/** The owner's socket. One fixed name — the owner is per FOX_AGENT_HOME. */
export function ownerSocketPath(): string {
  return join(agentHome(), "owner.sock");
}

/** Wire protocol version: a client/binary mismatch must be told, not misread. */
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
  const turns = new Map<string, AbortController>();
  const conns = new Set<Conn>();
  /** sessionId -> connections that want every turn event on that session */
  const subs = new Map<string, Set<Conn>>();
  /** sessionId -> the connection whose `attach` installed the current host */
  const hostOwner = new Map<string, Conn>();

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

  const srv = createServer((sock) => {
    let conn!: Conn;
    const link = new Link(sock, async (msg) => {
      const method = String(msg.method ?? "");
      const sessionId = typeof msg.sessionId === "string" ? msg.sessionId : "";

      if (method === "ping") return { ok: true, pid: process.pid, proto: OWNER_PROTO };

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
        turns.set(turnId, ctl);
        // The owner's abortTurn() reads this map; runTurnCore itself never
        // registers a controller — whoever starts a turn must.
        owner.adoptTurnController(sessionId, ctl);
        subscribe(conn, sessionId);
        void (async () => {
          let reason = "error";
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
            turns.delete(turnId);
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
          sink: (ev) => publish(sessionId, { type: "event", event: ev }),
        };
        owner.attachHost(sessionId, host);
        hostOwner.set(sessionId, conn);
        subscribe(conn, sessionId);
        return { ok: true };
      }

      if (method === "detach") {
        owner.detachHost(sessionId);
        if (hostOwner.get(sessionId) === conn) hostOwner.delete(sessionId);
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
    });
    conn = { link, sock, sessions: new Set() };
    conns.add(conn);

    const drop = () => {
      conns.delete(conn);
      for (const s of conn.sessions) subs.get(s)?.delete(conn);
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

  // A signal that shuts the daemon down cleanly (tests, a user killing it).
  for (const sig of ["SIGTERM", "SIGINT"] as const) {
    process.on(sig, () => process.exit(0));
  }
  // Keep the process alive (the server does that) and let callers await run.
  await new Promise<void>(() => {});
}
