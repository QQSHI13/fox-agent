/**
 * Client end of the session owner daemon.
 *
 * `connectOrSpawnOwner()` finds the owner for this FOX_AGENT_HOME or starts
 * one: probe for an answering socket first (a live owner is never displaced),
 * and replace a socket file left behind by a SIGKILL.
 *
 * `runTurnRemote()` is the transport substitution: it asks the owner to run a
 * turn and re-yields the streamed events as the same
 * `AsyncGenerator<AgentEvent>` an in-process `runTurnCore` produces. A caller
 * that already consumes the generator cannot tell which side ran the turn.
 */
import { existsSync } from "node:fs";
import { connectIpc, Link } from "../core/ipc.ts";
import type { UiBridge, UiStep } from "../core/ui.ts";
import { canSelfExec, selfCommand } from "../core/selfexec.ts";
import { childEnv } from "../core/childenv.ts";
import { daemonBuildId, readReloadMarker } from "../core/daemonbuild.ts";
import { pidAlive } from "../core/proc.ts";
import type { AgentEvent } from "../core/events.ts";
import type { Config } from "../core/config.ts";
import type { MediaPart, ProviderConfig } from "../providers/types.ts";
import { OWNER_FLAG, OWNER_PROTO, ownerSocketPath } from "./daemon.ts";

const CONNECT_DEADLINE_MS = 5_000;
/** How long a client waits through an owner reload instead of spawning a second one. */
const RELOAD_WAIT_MS = 45_000;

/** One cached link per socket path: every client call shares it. */
const links = new Map<string, Link>();

/** One in-flight connect/spawn per socket path: concurrent callers share it. */
const connecting = new Map<string, Promise<Link | null>>();

/**
 * Interactive bridges registered by session, so a `ui` REQUEST from the owner
 * daemon (a tool asking the user a question mid-turn) can be answered by THIS
 * process's terminal. Registered by the front end that owns the wizard; absent
 * in `-p`/headless runs, where the request is refused and the tool degrades.
 */
const uiBridges = new Map<string, UiBridge>();

export function registerUiBridge(
  sessionId: string,
  ui: UiBridge | undefined,
): void {
  if (ui) uiBridges.set(sessionId, ui);
  else uiBridges.delete(sessionId);
}

/**
 * Answer a request the owner daemon sends back to this client.
 *
 * Today there is one: `ui` — the owner proxying a tool's question (the `question`
 * tool) to the front end that started the turn. One process can have several
 * sessions with different bridges, so the sessionId picks which.
 */
async function handleOwnerRequest(
  msg: Record<string, unknown>,
): Promise<unknown> {
  const method = String(msg.method ?? "");
  if (method !== "ui") throw new Error(`unknown owner request ${method}`);
  const sessionId = typeof msg.sessionId === "string" ? msg.sessionId : "";
  const ui = uiBridges.get(sessionId);
  if (!ui)
    throw new Error(
      "no interactive UI attached to this session in this window",
    );
  const op = String(msg.op ?? "");
  const title = String(msg.title ?? "");
  if (op === "select") {
    const options = Array.isArray(msg.options)
      ? (msg.options as { value: string; label?: string }[])
      : [];
    const opts = (msg.opts ?? undefined) as { initial?: string } | undefined;
    const value = await ui.select(title, options, opts);
    return { ok: true, value };
  }
  if (op === "input") {
    const opts = (msg.opts ?? undefined) as
      | {
          initial?: string;
          hint?: string;
          secret?: boolean;
          allowEmpty?: boolean;
        }
      | undefined;
    const value = await ui.input(title, opts);
    return { ok: true, value };
  }
  if (op === "wizard") {
    const steps = Array.isArray(msg.steps) ? (msg.steps as UiStep[]) : [];
    const value = await ui.wizard(title, steps);
    return { ok: true, value };
  }
  throw new Error(`unknown ui operation ${op}`);
}

/**
 * The live owner link if one answers right now — never spawns a daemon and
 * never asks it to reload. Used by the MCP tools (a status print or a config
 * declaration must not start a daemon, and a cold dial can take 30-45 s).
 */
export async function liveOwnerLink(
  sockPath = ownerSocketPath(),
): Promise<Link | null> {
  const cached = links.get(sockPath);
  if (cached && !cached.closed) return cached;
  if (cached) links.delete(sockPath);
  const once = await connectOnce(sockPath);
  if (!once) return null;
  return adoptLink(sockPath, once.link);
}

/**
 * Make `link` the one cached link for `sockPath`.
 *
 * Two callers can dial the same socket at once (a cold daemon, a reconnect
 * racing a pool call). Only one link may survive: the loser used to be left
 * connected but unreachable from `links`, so `closeOwner()` could not close it
 * and a subscription holding it kept the process's event loop alive forever.
 */
const configListeners = new Set<(msg: Record<string, unknown>) => void>();

/**
 * Listen for `config_changed` pushes from any owner daemon this process is
 * linked to. Installed on every adopted link at creation, so a listener added
 * later (or removed and re-added) never needs to re-wrap `onEvent`.
 */
export function onOwnerConfigChange(
  fn: (msg: Record<string, unknown>) => void,
): () => void {
  configListeners.add(fn);
  return () => configListeners.delete(fn);
}

function adoptLink(sockPath: string, link: Link): Link {
  const existing = links.get(sockPath);
  if (existing && existing !== link && !existing.closed) {
    try {
      link.sock.destroy();
    } catch {}
    return existing;
  }
  link.addEventListener((msg) => {
    if (msg.type !== "config_changed") return;
    for (const fn of [...configListeners]) {
      try {
        fn(msg);
      } catch {}
    }
  });
  links.set(sockPath, link);
  return link;
}

/** Close the cached owner link (process teardown, tests). */
export function closeOwner(): void {
  for (const link of links.values()) {
    try {
      link.sock.destroy();
    } catch {}
  }
  links.clear();
}

/**
 * The owner's reload marker (`<agentHome>/owner.reload`). Read here so a client
 * that finds the socket gone WAITS for the daemon that is swapping itself
 * instead of spawning a second one (whose bind would fail, and whose spawn
 * races the reload).
 */
function ownerReloadMarker() {
  return readReloadMarker("owner");
}

/**
 * One connection attempt: dial, ping, check the protocol version.
 *
 * Returns the build the daemon booted with alongside the link so the caller can
 * decide whether the running owner is older than this client
 * ({@link connect} asks it to reload itself when it is).
 */
async function connectOnce(
  sockPath: string,
): Promise<{ link: Link; build?: string } | null> {
  const link = await connectIpc(sockPath, handleOwnerRequest);
  if (!link) return null;
  // The owner speaks one protocol version. A mismatch must be reported, not
  // silently misread — an old client against a new daemon would otherwise get
  // fields it does not understand and appear to work until something breaks.
  const pong = (await link.request({ method: "ping" }, 2_000)) as
    { ok?: boolean; proto?: number; build?: string } | undefined;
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
  return {
    link,
    ...(typeof pong.build === "string" ? { build: pong.build } : {}),
  };
}

/**
 * Poll until the owner is back after a reload, up to RELOAD_WAIT_MS.
 *
 * The marker is the signal, not a ping: the OLD daemon keeps answering while
 * it drains, so "something answers" is not "the swap happened". `starting`
 * covers drain + execve + the new process binding; the new daemon flips it to
 * `ready` right after its bind. Bails early when the marker says `failed` or
 * its pid is gone, so a broken reload does not hang the caller for 45 s.
 */
async function waitForReloadedOwner(sockPath: string): Promise<Link | null> {
  const deadline = Date.now() + RELOAD_WAIT_MS;
  while (Date.now() < deadline) {
    await Bun.sleep(50);
    const m = ownerReloadMarker();
    // no marker at all: nothing in flight that we can wait on
    if (!m) break;
    if (m.phase === "failed" || !pidAlive(m.pid)) break;
    if (m.phase === "starting") continue;
    const c = await connectOnce(sockPath);
    if (c) return c.link;
  }
  return null;
}

/**
 * Dial the owner, protocol-check it, and — when its build id differs from this
 * client's — ask it to reload itself onto the binary on disk, then wait for the
 * new process to answer.
 *
 * That is the upgrade path without a manual pkill: a rebuilt binary does
 * nothing for a process that is already running old code, and the owner has no
 * idle exit by design. The daemon's own `reload` handler no-ops when its
 * on-disk build is the one it booted with, so an "old" answer from an old
 * daemon (which does not know `reload` at all) is harmless.
 */
async function connect(sockPath: string): Promise<Link | null> {
  const first = await connectOnce(sockPath);
  if (!first) return null;
  // Only a process that could itself BE the daemon compares build ids. Under
  // `bun test` and in an embedder `daemonBuildId()` describes the embedder's
  // entry, not fox-agent's code, so "they differ" would be meaningless — and
  // would make every test connection ask a healthy owner to swap itself.
  if (canSelfExec() && first.build && first.build !== daemonBuildId()) {
    const res = (await first.link.request({ method: "reload" }, 5_000)) as
      { reloaded?: boolean; deferred?: boolean } | undefined;
    if (res?.reloaded === true) {
      // A reload asked while a turn is running is DEFERRED, not in flight: the
      // daemon swaps only once its turns drain. An accepted swap writes the
      // `starting` marker before it ACKs, so a marker that is not `starting`
      // means the swap is still pending (`deferred` spells that out; the marker
      // check also covers an old daemon that predates the flag). Waiting on the
      // marker here used to see none and give up at once, turning a busy — but
      // healthy — owner into "no owner daemon to subscribe to". Keep the live
      // link; when the swap finally happens it closes and the holder reconnects.
      const m = ownerReloadMarker();
      const swapping =
        res.deferred !== true && m?.phase === "starting" && pidAlive(m.pid);
      if (swapping) {
        try {
          first.link.sock.destroy();
        } catch {}
        return waitForReloadedOwner(sockPath);
      }
    }
  }
  return first.link;
}

/**
 * The live owner link for this FOX_AGENT_HOME, spawning the daemon if needed.
 *
 * Returns null when this process cannot relaunch fox-agent (tests, an embedder):
 * the caller then runs the turn in-process, exactly as before the daemon.
 */
export async function connectOrSpawnOwner(
  sockPath = ownerSocketPath(),
): Promise<Link | null> {
  const cached = links.get(sockPath);
  if (cached && !cached.closed) return cached;
  if (cached) links.delete(sockPath);

  // Single-flight per socket path. Two callers dialing a cold daemon at once
  // (the TUI's session attach + the MCP pool's warm call) used to each open
  // their OWN link and spawn their own daemon; only the last link landed in
  // `links`, the other leaked — connected, and held by whoever subscribed on
  // it. `closeOwner()` could not reach that orphan, so its ref kept the event
  // loop alive after exit and every quit hit the 5 s shutdown backstop.
  const inFlight = connecting.get(sockPath);
  if (inFlight) return inFlight;
  const attempt = connectOrSpawnOnce(sockPath).finally(() => {
    if (connecting.get(sockPath) === attempt) connecting.delete(sockPath);
  });
  connecting.set(sockPath, attempt);
  return attempt;
}

async function connectOrSpawnOnce(sockPath: string): Promise<Link | null> {
  const hit = await connect(sockPath);
  if (hit) return adoptLink(sockPath, hit);

  // A daemon may be mid-reload (drain → unlink → execve). Its marker goes down
  // before the socket disappears, so a client that finds no socket checks the
  // marker FIRST: waiting for the same daemon to come back beats spawning a
  // second one (whose bind would fail). This runs BEFORE the canSelfExec check
  // so a client that cannot spawn (tests, an
  // embedder) still rides out a reload instead of concluding there is no owner.
  const marker = ownerReloadMarker();
  if (marker && marker.phase === "starting" && pidAlive(marker.pid)) {
    const deadline = Date.now() + RELOAD_WAIT_MS;
    while (Date.now() < deadline) {
      await Bun.sleep(25);
      const c = await connect(sockPath);
      if (c) return adoptLink(sockPath, c);
      // the reload failed (execve threw, or the new binary exited): stop
      // waiting and fall through to the spawn path rather than hang 45 s
      const now = ownerReloadMarker();
      if (!now || now.phase === "failed" || !pidAlive(now.pid)) break;
    }
  }

  if (!canSelfExec()) return null;
  const { command, args } = selfCommand();
  // Keep a custom config path across spawn AND execve reload: without this a
  // `--config /other.toml` client spawned an owner on the default file, and
  // every reload reverted it. FOX_AGENT_CONFIG is inherited by childEnv.
  const configFlag = process.env.FOX_AGENT_CONFIG?.trim();
  try {
    const p = Bun.spawn({
      cmd: [
        command,
        ...args,
        OWNER_FLAG,
        sockPath,
        ...(configFlag ? ["--config", configFlag] : []),
      ],
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
      // win32: a non-detached child dies with its console/parent — the `fox
      // gateway` CLI exited and took the daemon (and its listener) with it.
      // POSIX children already survive, so no new process group is needed there.
      detached: process.platform === "win32",
      env: childEnv(),
    });
    p.unref();
  } catch {
    return null;
  }

  // (connectOrSpawnOwner handles the marker wait itself; see above.)
  const deadline = Date.now() + CONNECT_DEADLINE_MS;

  while (Date.now() < deadline) {
    await Bun.sleep(25);
    if (!existsSync(sockPath)) continue;
    const c = await connect(sockPath);
    if (c) return adoptLink(sockPath, c);
  }
  return null;
}

/**
 * Ask the running owner to swap itself onto the binary on disk.
 *
 * Returns `true` when the daemon ACKed a reload (it drains in the background;
 * the new process keeps the same PID and rewrites its marker to `ready`), and
 * `false` when no owner is reachable OR the binary on disk is the one it is
 * already running (it answers `reloaded: false` rather than paying a needless
 * exec). NEVER spawns an owner just to reload it: with no live link answering,
 * there is nothing to reload.
 */
export async function ownerReload(
  opts: { force?: boolean } = {},
  sockPath = ownerSocketPath(),
): Promise<boolean> {
  // No spawn here: use a raw dial, not connectOrSpawnOwner.
  const cached = links.get(sockPath);
  let link: Link | null = cached && !cached.closed ? cached : null;
  if (!link) {
    // connectOnce, not connect: this must not loop through the build-mismatch
    // reload that connect() performs.
    const once = await connectOnce(sockPath);
    link = once?.link ?? null;
  }
  if (!link) return false;
  const res = (await link.request(
    { method: "reload", ...(opts.force ? { force: true } : {}) },
    5_000,
  )) as { ok?: boolean; reloaded?: boolean } | undefined;
  return res?.ok === true && res.reloaded === true;
}

/**
 * Wait for an owner reload that is in progress to finish, then return a fresh
 * link (cached for later calls).
 *
 * Called after an ACKed reload so a caller that holds a subscription (the TUI's
 * `attachRemoteHost`) can re-subscribe on the NEW process. Without the wait the
 * re-subscribe would dial the old daemon during its drain and then be cut off
 * by the exec. Resolves false when the reload failed or timed out.
 */
export async function waitOwnerReload(
  sockPath = ownerSocketPath(),
): Promise<boolean> {
  // No `starting` marker means no swap is in flight: the reload was deferred
  // behind a running turn (or already finished). Waiting would either fail at
  // once or hand back a link to the OLD daemon; report false so the caller
  // knows the swap has not happened yet.
  const m = ownerReloadMarker();
  if (!m || m.phase !== "starting" || !pidAlive(m.pid)) return false;
  const link = await waitForReloadedOwner(sockPath);
  if (!link) return false;
  const prev = links.get(sockPath);
  if (prev && prev !== link) {
    try {
      prev.sock.destroy();
    } catch {}
  }
  // adoptLink installs the config_changed listener every adopted link carries;
  // a bare links.set() left the new link without one, so a config push after a
  // reload was silently dropped in this process.
  links.delete(sockPath);
  adoptLink(sockPath, link);
  return true;
}

/** One request over the cached owner link; undefined when there is no owner. */
async function ownerCall(
  sockPath: string,
  msg: Record<string, unknown>,
): Promise<Record<string, unknown> | undefined> {
  const link = await connectOrSpawnOwner(sockPath);
  if (!link) return undefined;
  const res = await link.request(msg, 2_000);
  return res && typeof res === "object"
    ? (res as Record<string, unknown>)
    : undefined;
}

export async function abortRemote(
  sessionId: string,
  sockPath = ownerSocketPath(),
): Promise<boolean> {
  const res = await ownerCall(sockPath, { method: "abort", sessionId });
  return res?.ok === true;
}

export async function steerRemote(
  sessionId: string,
  text: string,
  sockPath = ownerSocketPath(),
): Promise<boolean> {
  const res = await ownerCall(sockPath, { method: "steer", sessionId, text });
  return res?.ok === true;
}

export async function peekRemote(
  sessionId: string,
  sockPath = ownerSocketPath(),
): Promise<string[]> {
  const res = await ownerCall(sockPath, { method: "peek", sessionId });
  return Array.isArray(res?.steers) ? (res.steers as string[]) : [];
}

/** Take the newest parked message back, so any window can withdraw a steer. */
export async function withdrawRemote(
  sessionId: string,
  sockPath = ownerSocketPath(),
): Promise<string | undefined> {
  const res = await ownerCall(sockPath, { method: "withdraw", sessionId });
  return typeof res?.text === "string" ? res.text : undefined;
}

export async function runningRemote(
  sessionId: string,
  sockPath = ownerSocketPath(),
): Promise<boolean> {
  const res = await ownerCall(sockPath, { method: "running", sessionId });
  return res?.running === true;
}

export async function sessionEndRemote(
  sessionId: string,
  sockPath = ownerSocketPath(),
): Promise<boolean> {
  const res = await ownerCall(sockPath, { method: "sessionEnd", sessionId });
  return res?.ok === true;
}

export async function attachRemote(
  sessionId: string,
  provider: ProviderConfig,
  config: Config | undefined,
  sockPath = ownerSocketPath(),
  caps?: { ui?: boolean; excludeTools?: string[] },
): Promise<boolean> {
  const res = await ownerCall(sockPath, {
    method: "attach",
    sessionId,
    provider,
    ...(config ? { config } : {}),
    ...(caps?.ui ? { ui: true } : {}),
    ...(caps?.excludeTools ? { excludeTools: caps.excludeTools } : {}),
  });
  return res?.ok === true;
}

export async function detachRemote(
  sessionId: string,
  sockPath = ownerSocketPath(),
): Promise<boolean> {
  const res = await ownerCall(sockPath, { method: "detach", sessionId });
  return res?.ok === true;
}

export interface RemoteTurnOptions {
  signal?: AbortSignal;
  config?: Config;
  source?: string;
  lockKind?: string;
  continuationParentId?: string;
  /** assistant prefill for a continuation (ephemeral, see loop/continue.ts) */
  prefill?: string;
  /** `@path` media attachments for the user message, sent on the wire. */
  media?: MediaPart[];
  /** Tool names to withhold for this turn (ACP read-only mode), sent on the wire. */
  excludeTools?: string[];
  /**
   * True when the caller has a UiBridge for this session. The bridge itself
   * stays in this process — the daemon asks for it over the link, and the
   * `ui` request is answered by whatever registerUiBridge(sessionId) holds.
   */
  ui?: boolean;
  /**
   * The caller's own turn id, so a window that ALSO subscribes to the
   * broadcast can recognise its own turn and skip the duplicate copy. Omitted
   * (a one-shot run) means a fresh id is generated here.
   */
  turnId?: string;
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
  opts: { onLinkClosed?: () => void } = {},
): Promise<() => void> {
  const link = await connectOrSpawnOwner(sockPath);
  // Loud, not silent: a window whose subscription is missing renders nothing
  // for turns it did not start, and a no-op return makes that look like a
  // working window. The caller decides how to surface it.
  if (!link) throw new Error("no owner daemon to subscribe to");
  const release = link.hold();
  // Independent listener registration: removal is exact and LIFO-independent
  // (the old saved-and-restored single slot resurrected unsubscribed handlers
  // when an outer subscriber left while an inner handler sat on top).
  const offEvent = link.addEventListener((msg) => {
    if (msg.sessionId === sessionId) onMessage(msg);
  });
  const offClose = link.addCloseListener(() => {
    opts.onLinkClosed?.();
  });
  const res = (await link.request(
    { method: "subscribe", sessionId },
    2_000,
  )) as { ok?: boolean; running?: boolean; steers?: string[] } | undefined;
  if (!res?.ok) {
    offEvent();
    offClose();
    release();
    throw new Error("owner refused the subscription");
  }
  // Seed the live state the daemon already knows, so a window that just
  // attached paints the current spinner/steer rows without polling.
  onMessage({ sessionId, type: "running", running: res.running === true });
  onMessage({
    sessionId,
    type: "steers",
    steers: Array.isArray(res.steers) ? res.steers : [],
  });
  return () => {
    offEvent();
    offClose();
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
  if (!link)
    throw new Error("no owner daemon and this process cannot start one");
  // The cached link is unref'd so an idle one never keeps a process alive. A
  // turn is not idle: events arrive on this channel until `turn_end`, so hold
  // the event loop open for that long or a one-shot `-p` would exit first.
  const release = link.hold();

  const turnId =
    opts.turnId ??
    `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  // Events for THIS turn, in arrival order. The link is shared by every client
  // call, so a second turn's events must not leak into this generator.
  const queue: AgentEvent[] = [];
  let ended = false;
  let endReason: string | undefined;
  // A real `done` already crossed the wire: the terminator must not invent a
  // second one (an aborted turn ends with done("aborted") AND turn_end("aborted"),
  // which used to arrive as two done events, the second one "error: aborted").
  let sawDone = false;
  // Set when the CHANNEL dies mid-turn (a reload, a killed owner): the events
  // will never arrive, so the generator must end with a clear error instead of
  // waiting on `wake` forever.
  let linkClosed = false;
  let wake: (() => void) | null = null;
  const notify = () => {
    const w = wake;
    wake = null;
    w?.();
  };

  const offEvent = link.addEventListener((msg) => {
    if (msg.turnId !== turnId) return;
    if (msg.type === "event") {
      const ev = msg.event as AgentEvent;
      if (ev.type === "done") sawDone = true;
      queue.push(ev);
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
  });
  const offClose = link.addCloseListener(() => {
    linkClosed = true;
    notify();
  });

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
        ...(opts.continuationParentId !== undefined
          ? { continuationParentId: opts.continuationParentId }
          : {}),
        ...(opts.prefill ? { prefill: opts.prefill } : {}),
        ...(opts.media?.length ? { media: opts.media } : {}),
        ...(opts.excludeTools ? { excludeTools: opts.excludeTools } : {}),
        ...(opts.ui ? { ui: true } : {}),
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
      if (linkClosed) throw new Error("the owner daemon restarted mid-turn");
      await new Promise<void>((r) => (wake = r));
    }
    while (queue.length) yield queue.shift()!;
    // An error that arrived without a done event (a throw before the loop) is
    // reported the way an in-process turn would surface it. The body here was
    // empty, so the stream just ended and callers (ACP, `-p`, TUI) treated a
    // failed turn as success. Synthesize a `done` carrying the error reason —
    // but only when the turn did not already send one.
    if (!sawDone && endReason) {
      yield {
        type: "done",
        reason:
          endReason === "aborted" || endReason.startsWith("error")
            ? endReason
            : `error: ${endReason}`,
      } as AgentEvent;
    }
  } finally {
    opts.signal?.removeEventListener("abort", onAbort);
    offEvent();
    offClose();
    release();
  }
}
