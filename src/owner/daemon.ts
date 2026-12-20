/**
 * The session OWNER daemon: one process per machine (per FOX_AGENT_HOME) that
 * owns a `TurnOwner` and runs turns for whichever client asks.
 *
 * This is Phase 2 of PLAN-single-owner.md, first increment. It is deliberately
 * small: a unix-socket server speaking the same NDJSON `Link` the MCP pool uses,
 * holding a `TurnOwner` instance (steer.ts) and driving `runTurnCore` through it.
 * Events are streamed back to the requesting connection; the turn is keyed by a
 * client-chosen `turnId`.
 *
 * Why a daemon at all: today every fox process has its own module-level steer
 * state and a PID-file lock (`store/lock.ts`) to keep two writers from
 * interleaving one session's transcript. Once one process owns every turn, that
 * state is in-process state and the lock has nothing left to arbitrate. This
 * increment builds the owner; routing the front ends through it and deleting
 * the lock come next.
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

export async function runOwnerDaemon(sockPath: string): Promise<void> {
  // Never displace a live owner: probe for an answer, don't just trust the file.
  if (await socketAnswers(sockPath)) process.exit(0);
  try {
    if (existsSync(sockPath)) rmSync(sockPath, { force: true });
  } catch {}

  const owner = new TurnOwner();
  const turns = new Map<string, AbortController>();
  const conns = new Set<Socket>();

  const srv = createServer((sock) => {
    conns.add(sock);
    const link = new Link(sock, async (msg) => {
      const method = String(msg.method ?? "");
      const sessionId = typeof msg.sessionId === "string" ? msg.sessionId : "";

      if (method === "ping") return { ok: true, pid: process.pid, proto: OWNER_PROTO };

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
        void (async () => {
          let reason = "error";
          try {
            for await (const ev of runTurnCore(sessionId, provider, text, ctl.signal, {
              owner,
              config,
              source: typeof msg.source === "string" ? (msg.source as string) : "owner",
              lockKind: typeof msg.lockKind === "string" ? (msg.lockKind as string) : undefined,
              ...(typeof msg.continuationParentId === "string"
                ? { continuationParentId: msg.continuationParentId }
                : {}),
            })) {
              if (ev.type === "done") reason = ev.reason;
              link.notify({ type: "event", turnId, sessionId, event: ev });
            }
          } catch (e) {
            reason = `error ${(e as Error).message ?? e}`;
            link.notify({ type: "error", turnId, sessionId, message: reason });
          } finally {
            turns.delete(turnId);
            link.notify({ type: "turn_end", turnId, sessionId, reason });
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
        // host's sink forwards every turn event on this connection.
        const provider = msg.provider as ProviderConfig | undefined;
        if (!provider) throw new Error("attach requires provider");
        const host: SessionHost = {
          provider: () => provider,
          config: () => msg.config as Config | undefined,
          sink: (ev) => link.notify({ type: "event", sessionId, event: ev }),
        };
        owner.attachHost(sessionId, host);
        return { ok: true };
      }

      if (method === "detach") {
        owner.detachHost(sessionId);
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
    sock.on("close", () => {
      conns.delete(sock);
      void link;
    });
    sock.on("error", () => {
      conns.delete(sock);
    });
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
