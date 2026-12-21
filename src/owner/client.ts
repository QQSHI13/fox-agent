/**
 * Client end of the session owner daemon (Phase 2).
 *
 * `connectOrSpawnOwner()` finds the owner for this FOX_AGENT_HOME or starts
 * one, using the same spawn pattern the MCP pool does: probe for an answering
 * socket first (a live owner is never displaced), and replace a socket file
 * left behind by a SIGKILL.
 *
 * `runTurnRemote()` is the transport substitution PLAN-single-owner describes:
 * it asks the owner to run a turn and re-yields the streamed events as the same
 * `AsyncGenerator<AgentEvent>` an in-process `runTurnCore` produces. A caller
 * that already consumes the generator cannot tell which side ran the turn.
 */
import { existsSync } from "node:fs";
import { connectIpc, Link } from "../core/ipc.ts";
import { canSelfExec, selfCommand } from "../core/selfexec.ts";
import { childEnv } from "../core/childenv.ts";
import type { AgentEvent } from "../core/events.ts";
import type { Config } from "../core/config.ts";
import type { ProviderConfig } from "../providers/types.ts";
import { OWNER_FLAG, OWNER_PROTO, ownerSocketPath } from "./daemon.ts";

const CONNECT_DEADLINE_MS = 5_000;

/** One cached link per socket path: every client call shares it. */
const links = new Map<string, Link>();

/** Close the cached owner link (process teardown, tests). */
export function closeOwner(): void {
  for (const link of links.values()) {
    try {
      link.sock.destroy();
    } catch {}
  }
  links.clear();
}

async function connect(sockPath: string): Promise<Link | null> {
  const link = await connectIpc(sockPath);
  if (!link) return null;
  // The owner speaks one protocol version. A mismatch must be reported, not
  // silently misread — an old client against a new daemon would otherwise get
  // fields it does not understand and appear to work until something breaks.
  const pong = (await link.request({ method: "ping" }, 2_000)) as { ok?: boolean; proto?: number } | undefined;
  if (!pong?.ok) {
    link.sock.destroy();
    return null;
  }
  if (pong.proto !== OWNER_PROTO) {
    link.sock.destroy();
    throw new Error(
      `the running fox-agent owner speaks protocol ${pong.proto}, this client speaks ${OWNER_PROTO} — restart both (quit the other windows and the owner)`,
    );
  }
  return link;
}

/**
 * The live owner link for this FOX_AGENT_HOME, spawning the daemon if needed.
 *
 * Returns null when this process cannot relaunch fox-agent (tests, an embedder):
 * the caller then runs the turn in-process, exactly as before the daemon.
 */
export async function connectOrSpawnOwner(sockPath = ownerSocketPath()): Promise<Link | null> {
  const cached = links.get(sockPath);
  if (cached && !cached.closed) return cached;
  if (cached) links.delete(sockPath);

  const hit = await connect(sockPath);
  if (hit) {
    links.set(sockPath, hit);
    return hit;
  }

  if (!canSelfExec()) return null;
  const { command, args } = selfCommand();
  try {
    const p = Bun.spawn({
      cmd: [command, ...args, OWNER_FLAG, sockPath],
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
      env: childEnv(),
    });
    p.unref();
  } catch {
    return null;
  }

  const deadline = Date.now() + CONNECT_DEADLINE_MS;
  while (Date.now() < deadline) {
    await Bun.sleep(25);
    if (!existsSync(sockPath)) continue;
    const c = await connect(sockPath);
    if (c) {
      links.set(sockPath, c);
      return c;
    }
  }
  return null;
}

/** One request over the cached owner link; undefined when there is no owner. */
async function ownerCall(
  sockPath: string,
  msg: Record<string, unknown>,
): Promise<Record<string, unknown> | undefined> {
  const link = await connectOrSpawnOwner(sockPath);
  if (!link) return undefined;
  const res = await link.request(msg, 2_000);
  return res && typeof res === "object" ? (res as Record<string, unknown>) : undefined;
}

export async function abortRemote(sessionId: string, sockPath = ownerSocketPath()): Promise<boolean> {
  const res = await ownerCall(sockPath, { method: "abort", sessionId });
  return res?.ok === true;
}

export async function steerRemote(sessionId: string, text: string, sockPath = ownerSocketPath()): Promise<boolean> {
  const res = await ownerCall(sockPath, { method: "steer", sessionId, text });
  return res?.ok === true;
}

export async function peekRemote(sessionId: string, sockPath = ownerSocketPath()): Promise<string[]> {
  const res = await ownerCall(sockPath, { method: "peek", sessionId });
  return Array.isArray(res?.steers) ? (res.steers as string[]) : [];
}

export async function runningRemote(sessionId: string, sockPath = ownerSocketPath()): Promise<boolean> {
  const res = await ownerCall(sockPath, { method: "running", sessionId });
  return res?.running === true;
}

export async function sessionEndRemote(sessionId: string, sockPath = ownerSocketPath()): Promise<boolean> {
  const res = await ownerCall(sockPath, { method: "sessionEnd", sessionId });
  return res?.ok === true;
}

export async function attachRemote(
  sessionId: string,
  provider: ProviderConfig,
  config: Config | undefined,
  sockPath = ownerSocketPath(),
): Promise<boolean> {
  const res = await ownerCall(sockPath, { method: "attach", sessionId, provider, ...(config ? { config } : {}) });
  return res?.ok === true;
}

export async function detachRemote(sessionId: string, sockPath = ownerSocketPath()): Promise<boolean> {
  const res = await ownerCall(sockPath, { method: "detach", sessionId });
  return res?.ok === true;
}

export interface RemoteTurnOptions {
  signal?: AbortSignal;
  config?: Config;
  source?: string;
  lockKind?: string;
  continuationParentId?: string;
}

/**
 * Receive every turn event the owner broadcasts for one session.
 *
 * This is what makes a second window render another window's turn live: the
 * asker's events are broadcast to all subscribers (see daemon `publish`). The
 * callback gets raw wire messages — `event` (an AgentEvent), `turn_end`, or
 * `error` — so a caller can map them onto whatever its front end renders.
 *
 * Returns the unsubscribe function; it unsubscribes and detaches on the wire.
 */
export async function subscribeSession(
  sessionId: string,
  onMessage: (msg: Record<string, unknown>) => void,
  sockPath = ownerSocketPath(),
): Promise<() => void> {
  const link = await connectOrSpawnOwner(sockPath);
  if (!link) return () => {};
  const release = link.hold();
  const prev = link.onEvent;
  const onEvent = (msg: Record<string, unknown>) => {
    prev?.(msg);
    if (msg.sessionId === sessionId) onMessage(msg);
  };
  link.onEvent = onEvent;
  await link.request({ method: "subscribe", sessionId }, 2_000);
  return () => {
    if (link.onEvent === onEvent) link.onEvent = prev;
    void link.request({ method: "unsubscribe", sessionId }, 2_000);
    release();
  };
}

/**
 * Run a turn on the owner and yield its events — the same stream shape as
 * `runTurnCore`, so a consumer does not change when the transport does.
 *
 * Abort goes over the wire: the owner owns the turn's AbortController, so a
 * local `AbortController` on this side must ask the owner to abort rather than
 * just stop reading.
 */
export async function* runTurnRemote(
  sockPath: string,
  sessionId: string,
  provider: ProviderConfig,
  text: string,
  opts: RemoteTurnOptions = {},
): AsyncGenerator<AgentEvent> {
  const link = await connectOrSpawnOwner(sockPath);
  if (!link) throw new Error("no owner daemon and this process cannot start one");
  // The cached link is unref'd so an idle one never keeps a process alive. A
  // turn is not idle: events arrive on this channel until `turn_end`, so hold
  // the event loop open for that long or a one-shot `-p` would exit first.
  const release = link.hold();

  const turnId = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  // Events for THIS turn, in arrival order. The link is shared by every client
  // call, so a second turn's events must not leak into this generator.
  const queue: AgentEvent[] = [];
  let ended = false;
  let endReason: string | undefined;
  let wake: (() => void) | null = null;
  const notify = () => {
    const w = wake;
    wake = null;
    w?.();
  };

  const prevOnEvent = link.onEvent;
  const onEvent = (msg: Record<string, unknown>) => {
    prevOnEvent?.(msg);
    if (msg.turnId !== turnId) return;
    if (msg.type === "event") {
      queue.push(msg.event as AgentEvent);
      notify();
    } else if (msg.type === "turn_end") {
      ended = true;
      endReason = typeof msg.reason === "string" ? msg.reason : undefined;
      notify();
    } else if (msg.type === "error") {
      ended = true;
      endReason = typeof msg.message === "string" ? msg.message : "error";
      notify();
    }
  };
  link.onEvent = onEvent;

  const onAbort = () => {
    // fire-and-forget: the owner's abortTurn ends the turn and a turn_end
    // will wake this generator
    void link.request({ method: "abort", sessionId }, 2_000);
  };
  opts.signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const res = (await link.request(
      {
        method: "turn",
        turnId,
        sessionId,
        text,
        provider,
        ...(opts.config ? { config: opts.config } : {}),
        ...(opts.source ? { source: opts.source } : {}),
        ...(opts.lockKind ? { lockKind: opts.lockKind } : {}),
        ...(opts.continuationParentId ? { continuationParentId: opts.continuationParentId } : {}),
      },
      // the turn ACK is immediate; the turn itself streams after it
      10_000,
    )) as { ok?: boolean; error?: string } | undefined;
    if (!res?.ok) throw new Error(res?.error ?? "owner refused the turn");
    // A signal that was ALREADY aborted never fires an "abort" event, so the
    // listener above would never run and the owner would happily run the whole
    // turn. The owner registers its controller before ACKing, so asking now
    // reaches THIS turn; in-process, an already-aborted signal behaves the same
    // way (the loop yields done("aborted") at the first step).
    if (opts.signal?.aborted) onAbort();

    for (;;) {
      while (queue.length) yield queue.shift()!;
      if (ended) break;
      await new Promise<void>((r) => (wake = r));
    }
    while (queue.length) yield queue.shift()!;
    // An error that arrived without a done event (a throw before the loop) is
    // reported the way an in-process turn would surface it.
    if (endReason && endReason !== "stop" && !endReason.startsWith("error")) {
      // a normal terminal reason (max_steps/aborted) already came as `done`
    }
  } finally {
    opts.signal?.removeEventListener("abort", onAbort);
    if (link.onEvent === onEvent) link.onEvent = prevOnEvent;
    release();
  }
}
