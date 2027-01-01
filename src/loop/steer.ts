/**
 * Turns and steering — owner of "what the agent does next" for a session.
 *
 * A steered message is a normal user message that arrived while the agent was
 * busy (or between turns), so this module treats it as exactly that: text goes
 * on the session's queue, and this module makes sure a turn consumes it. No
 * client decides whether a turn happens; a client only says how to *render*
 * one and how to reach the model (see `SessionHost`).
 *
 * Why the lifecycle lives here and not in the clients
 * ---------------------------------------------------
 * Six fixes in 19 commits went into "a steered message never arrives"
 * (a0b3cd6, 9db7e32, 9bbd1a4, 841f6f2, b132b88, d5db285, d18317b/a84f63a,
 * eabab95 → reverted by bb8a6f4, 918745d, b4b2d5b). Every one of them patched
 * the window it was reported from, because the queue was written by anyone,
 * drained only by a running turn, and left ownerless while idle. One of them
 * (eabab95) even tried starting a turn from a client — and was reverted
 * because it re-entered the *turn* from inside the turn's own `finally`.
 *
 * The durable shape is the opposite: the queue, the turn registry, the
 * dispatch decision and the turn driver are all here, in core; the client
 * supplies a render sink and a provider. Re-entrancy is avoided structurally —
 * dispatch runs from a macrotask and is guarded by `running`.
 *
 * Invariants
 * ----------
 * 1. A steer is never dropped. Delivery either happens or the text is put
 *    back with `requeueSteer`; `failTurn` does the latter.
 * 2. Exactly one drainer acts on a given steer: draining is atomic, and
 *    dispatch is suppressed while `running`.
 * 3. A session is QUIESCENT only when no turn runs, no steer is queued and no
 *    background job is live. One-shot clients (ACP prompt, --print) and
 *    `--print` wait for that before finishing — see `waitQuiescent`.
 *
 * Wakes
 * -----
 * A wake is not text: it is the notification that a durable message landed
 * outside any turn (an auto-backgrounded tool result, today). The message is
 * already persisted, so a wake only schedules the turn that will make the
 * agent read it — mid-turn it is consumed at the next step boundary, after
 * the turn it starts a continuation turn. It rides the same queue, pump and
 * dispatch machinery as a steer so the delivery guarantees above apply
 * unchanged.
 *
 * State ownership
 * ---------------
 * Every map lives on a `TurnOwner` instance, not in module scope: one owner is a
 * process and every client talks to it. The exported bare functions are the
 * in-process default owner —
 * exactly the state this module always had, just held in an object so a second
 * owner (a daemon, a test) can exist beside it.
 */
import type { AgentEvent } from "../core/events.ts";
import type { Config } from "../core/config.ts";
import type { UiBridge } from "../core/ui.ts";
import type { ProviderConfig, ChatFn } from "../providers/types.ts";
import { runTurnCore } from "./turn.ts";

/**
 * What a client contributes to a session it owns.
 *
 * Deliberately narrow: the client does not decide *if* or *when* a turn runs,
 * only how one is rendered (`sink`) and how the model is reached (`provider`,
 * `chat`). Provider is a thunk because the TUI's `/model` and `/login` replace
 * it live — a captured copy would keep calling the old endpoint forever.
 */
export interface SessionHost {
  provider: () => ProviderConfig;
  config?: () => Config | undefined;
  chat?: ChatFn;
  ui?: UiBridge;
  /**
   * Tool names withheld from this host's turns. Carried on the host (not just
   * per turn) so a STEERED turn started by core honours the same restriction a
   * client-asked turn did — ACP read-only mode forwarded over the owner link.
   */
  excludeTools?: string[];
  /**
   * Render one turn event. The client decides how a turn LOOKS, never whether
   * or when one runs: core drives `runTurnCore` and pushes each event here.
   *
   * May be async — an ACP notify is a socket write — and `startTurn` awaits it,
   * so a slow sink cannot reorder events against the turn.
   */
  sink?: (ev: AgentEvent) => void | Promise<void>;
  /** A turn is about to start (the client paints its own busy state). */
  onTurnStart?: (text: string) => void;
  /** A turn finished; `reason` is the `done` event's reason. */
  onTurnEnd?: (reason: string, error?: unknown) => void;
}

/** One owner of every session's turn lifecycle. */
export class TurnOwner {
  private readonly pending = new Map<string, string[]>();
  private readonly wakes = new Map<string, string[]>();
  private readonly hosts = new Map<string, SessionHost>();
  private readonly running = new Map<string, number>();
  private readonly controllers = new Map<string, AbortController>();
  private readonly background = new Map<string, number>();
  private readonly quiesceWaiters = new Map<string, Array<() => void>>();
  /** A session whose last dispatch threw: do not spin on it. */
  private readonly blocked = new Set<string>();
  /** Sessions with a dispatch already scheduled — one pump at a time. */
  private readonly dispatching = new Set<string>();
  /**
   * Called whenever a session's steer queue changes shape (push, drain,
   * requeue, withdraw, release). The owner daemon uses it to PUSH the new
   * queue to every subscribed window, so a dock showing "steering 1/1" clears
   * the moment the turn claims the text instead of waiting on a poll that a
   * freshly created or switched session never re-arms.
   */
  onSteerChange?: (sessionId: string, steers: string[]) => void;

  private notifySteer(sessionId: string): void {
    if (!this.onSteerChange) return;
    try {
      this.onSteerChange(sessionId, this.peekSteer(sessionId));
    } catch {}
  }

  // ---- steer queue --------------------------------------------------------

  /** Queue text for this session's agent. Starts a turn if none is running. */
  steer(sessionId: string, text: string): void {
    this.push(sessionId, text);
    // asking again is the right retry signal after a failed dispatch
    this.blocked.delete(sessionId);
    this.notifySteer(sessionId);
    this.pump(sessionId);
  }

  /**
   * Snapshot of this session's still-undelivered steers, oldest first.
   *
   * A UI renders these above its input dock so a steered message stays visible
   * until it is consumed. Read-only: a drainer must use `drainSteer`, which is
   * the atomic claim (peeking and then taking can race another drainer).
   */
  peekSteer(sessionId: string): string[] {
    const q = this.pending.get(sessionId);
    return q ? [...q] : [];
  }

  /** True without allocating — for a per-frame poll. */
  hasSteer(sessionId: string): boolean {
    return (this.pending.get(sessionId)?.length ?? 0) > 0;
  }

  /**
   * Withdraw a steered message before a turn consumes it, so a UI can hand it
   * back to the editor. `index` is the position in the oldest-first queue;
   * omitted it means the most recent entry (the back of the queue). Undefined
   * when there is nothing to withdraw — the queue is empty, a turn already
   * drained it into the context, or the index is out of range.
   */
  withdrawSteer(sessionId: string, index?: number): string | undefined {
    const q = this.pending.get(sessionId);
    if (!q?.length) return undefined;
    const at = index === undefined ? q.length - 1 : index;
    if (!Number.isInteger(at) || at < 0 || at >= q.length) return undefined;
    const [text] = q.splice(at, 1);
    if (!q.length) this.pending.delete(sessionId);
    this.notifySteer(sessionId);
    return text;
  }

  /**
   * Atomically take everything steered since the last claim. The caller owns the
   * returned texts and must deliver them, or put them back with `requeueSteer`.
   */
  drainSteer(sessionId: string): string[] {
    const q = this.pending.get(sessionId);
    if (!q?.length) return [];
    this.pending.delete(sessionId);
    this.notifySteer(sessionId);
    return q;
  }

  /** Put texts back at the FRONT of the queue (a failed delivery, oldest first). */
  requeueSteer(sessionId: string, texts: string[]): void {
    if (!texts.length) return;
    const q = this.pending.get(sessionId) ?? [];
    this.pending.set(sessionId, [...texts, ...q]);
    this.notifySteer(sessionId);
  }

  private push(sessionId: string, text: string): void {
    const q = this.pending.get(sessionId);
    if (q) q.push(text);
    else this.pending.set(sessionId, [text]);
  }

  // ---- wakes: a durable message needs a turn, not a user message ----------

  /**
   * Notify the steering layer that a durable message just landed outside any
   * turn — today, the result of an auto-backgrounded tool call. The message
   * itself is NOT queued (it is already in the transcript); what is queued is
   * the obligation to run a turn that reads it.
   *
   * `parentId` is the landed message's id: the continuation turn starts its
   * step chain from it, so lineage reflects that the reply answers the result.
   */
  notifyTurn(sessionId: string, parentId: string): void {
    const q = this.wakes.get(sessionId);
    if (q) q.push(parentId);
    else this.wakes.set(sessionId, [parentId]);
    // asking again is the right retry signal after a failed dispatch
    this.blocked.delete(sessionId);
    this.pump(sessionId);
  }

  /** Atomically take every wake queued since the last claim. */
  drainWakes(sessionId: string): string[] {
    const q = this.wakes.get(sessionId);
    if (!q?.length) return [];
    this.wakes.delete(sessionId);
    return q;
  }

  /** Put wakes back (a failed delivery), preserving their order. */
  requeueWakes(sessionId: string, parentIds: string[]): void {
    if (!parentIds.length) return;
    const q = this.wakes.get(sessionId) ?? [];
    this.wakes.set(sessionId, [...parentIds, ...q]);
  }

  private hasWakes(sessionId: string): boolean {
    return (this.wakes.get(sessionId)?.length ?? 0) > 0;
  }

  /** True when anything is waiting for a turn: steered text or a landed result. */
  hasPending(sessionId: string): boolean {
    return this.hasSteer(sessionId) || this.hasWakes(sessionId);
  }

  // ---- session hosts: how to talk to the model, and where output goes ------

  /** Attach a client to a session. Starts a turn if a steer is already waiting. */
  attachHost(sessionId: string, host: SessionHost): void {
    this.hosts.set(sessionId, host);
    this.pump(sessionId);
  }

  detachHost(sessionId: string): void {
    this.hosts.delete(sessionId);
    this.blocked.delete(sessionId);
    this.dispatching.delete(sessionId);
  }

  hasHost(sessionId: string): boolean {
    return this.hosts.has(sessionId);
  }

  /** Detach only when `host` is still the installed host (never tear down a newer client's). */
  detachHostIf(sessionId: string, host: SessionHost): void {
    if (this.hosts.get(sessionId) === host) this.detachHost(sessionId);
  }

  /** Drop every pending wake for a session (tests, teardown). */
  resetWakes(sessionId: string): void {
    this.wakes.delete(sessionId);
  }

  // ---- turn registry -------------------------------------------------------

  /**
   * Turns in flight per session, by depth.
   *
   * Counted, not a set: everything between `runTurnCore` and the caller can nest
   * — `startTurn` brackets the whole dispatch itself and `runTurnCore` brackets
   * its own body. With a set, the inner release would clear the flag while the
   * outer turn was still running, which is exactly how a second turn could
   * start on top of a live one.
   */
  turnStarted(sessionId: string): void {
    this.running.set(sessionId, (this.running.get(sessionId) ?? 0) + 1);
    this.dispatching.delete(sessionId); // this turn will drain whatever is parked
  }

  turnEnded(sessionId: string): void {
    const n = (this.running.get(sessionId) ?? 0) - 1;
    if (n > 0) {
      this.running.set(sessionId, n);
      return;
    }
    this.running.delete(sessionId);
    this.controllers.delete(sessionId);
    // a steer that arrived after the turn's last step boundary has no turn left
    // to reach — start one for it
    this.pump(sessionId);
    this.checkQuiescent(sessionId);
  }

  turnRunning(sessionId: string): boolean {
    return (this.running.get(sessionId) ?? 0) > 0;
  }

  /**
   * Adopt an externally created controller as the session's interrupt handle.
   *
   * A client that starts a turn itself (`session/prompt` in ACP) unifies two
   * cancellation sources — the protocol's `session/cancel` and the request's own
   * signal — into one controller it owns. Registering it here means `abortTurn`
   * reaches that turn too, so every cancel path is one call rather than each
   * client keeping its own map.
   */
  adoptTurnController(sessionId: string, ctl: AbortController): void {
    this.controllers.set(sessionId, ctl);
  }

  /**
   * Abort the running turn for this session, if any. Here rather than in each
   * client so a cancel path (TUI esc, ACP `session/cancel`) is one
   * implementation.
   */
  abortTurn(sessionId: string, _reason = "cancelled"): boolean {
    const ctl = this.controllers.get(sessionId);
    if (!ctl) return false;
    ctl.abort();
    return true;
  }

  // ---- background work -----------------------------------------------------
  //
  // A session is not finished while a detached eval is still running: the job
  // will steer on completion, which is what wakes the agent up. The count lives
  // here (not in the repl tool) so quiescence is one predicate, and so the repl
  // can report its own lifecycle without this module importing it.

  /** A detached eval started: the session is not idle until it ends. */
  backgroundStarted(sessionId: string): void {
    this.background.set(sessionId, (this.background.get(sessionId) ?? 0) + 1);
  }

  /** Pair to `backgroundStarted`. Re-checks quiescence: this may be the last one. */
  backgroundEnded(sessionId: string): void {
    const n = (this.background.get(sessionId) ?? 0) - 1;
    if (n > 0) this.background.set(sessionId, n);
    else this.background.delete(sessionId);
    this.checkQuiescent(sessionId);
  }

  /** Live detached evals for this session. */
  backgroundCount(sessionId: string): number {
    return this.background.get(sessionId) ?? 0;
  }

  // ---- quiescence ----------------------------------------------------------

  /**
   * Nothing left to do: no turn, no queued steer, no live background job.
   *
   * One-shot surfaces wait for this before finishing. `fox -p`, an ACP prompt and
   * an ACP prompt all want the same semantics — "answer, and keep going
   * while the answer is still producing work" — and that is exactly this
   * predicate, so it cannot drift between them.
   */
  isQuiescent(sessionId: string): boolean {
    return (
      !this.turnRunning(sessionId) &&
      !this.hasPending(sessionId) &&
      !this.dispatching.has(sessionId) &&
      this.backgroundCount(sessionId) === 0
    );
  }

  /** Resolve once the session is quiescent (immediately if it already is). */
  waitQuiescent(sessionId: string): Promise<void> {
    if (this.isQuiescent(sessionId)) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const list = this.quiesceWaiters.get(sessionId) ?? [];
      list.push(resolve);
      this.quiesceWaiters.set(sessionId, list);
    });
  }

  private checkQuiescent(sessionId: string): void {
    if (!this.isQuiescent(sessionId)) return;
    const waiters = this.quiesceWaiters.get(sessionId);
    if (!waiters?.length) return;
    this.quiesceWaiters.delete(sessionId);
    for (const resolve of waiters) resolve();
  }

  /**
   * Drop every trace of a session. Undelivered text is RETURNED, not silently
   * discarded — the caller decides whether to persist it or report it.
   */
  releaseSteer(sessionId: string): string[] {
    const left = this.drainSteer(sessionId);
    this.notifySteer(sessionId);
    this.hosts.delete(sessionId);
    this.running.delete(sessionId);
    this.controllers.delete(sessionId);
    this.dispatching.delete(sessionId);
    this.blocked.delete(sessionId);
    this.wakes.delete(sessionId);
    this.background.delete(sessionId);
    const waiters = this.quiesceWaiters.get(sessionId);
    this.quiesceWaiters.delete(sessionId);
    for (const resolve of waiters ?? []) resolve();
    return left;
  }

  // ---- dispatch ------------------------------------------------------------

  /**
   * Ensure something will consume the queue: a running turn already will (it
   * drains at its next step boundary), otherwise start one.
   *
   * Runs on a macrotask, never inline. `steer` is called from a tool completion
   * (repl), a key handler (TUI ctrl+s) and the turn loop's own exit path, so
   * inline work here would re-enter the turn machinery mid-frame — the exact
   * failure that got eabab95 reverted. The delay also lets a steer landing
   * during a turn's final peeks be picked up by that turn.
   */
  private pump(sessionId: string): void {
    if (this.turnRunning(sessionId)) return; // a turn owns the queue
    if (this.dispatching.has(sessionId)) return;
    if (this.blocked.has(sessionId)) return;
    if (!this.hasPending(sessionId)) return;
    if (!this.hosts.has(sessionId)) return; // nobody to render it yet: stay queued
    this.dispatching.add(sessionId);
    setTimeout(() => {
      this.dispatching.delete(sessionId);
      // re-check: the world moved during the macrotask
      if (
        this.turnRunning(sessionId) ||
        this.blocked.has(sessionId) ||
        !this.hasPending(sessionId)
      ) {
        this.checkQuiescent(sessionId);
        return;
      }
      void this.startTurn(sessionId);
    }, 0);
  }

  /**
   * Drain the queue into one turn and drive it.
   *
   * This is the ONLY place a turn starts without a client asking for it, and it
   * is why core — not the client — owns the decision. Steered text is a normal
   * user message: `runTurnCore` persists it as a user node and (with `quiet`
   * unset) emits the `user` event, so every client renders it the same way it
   * renders a typed message. A wake contributes no text — its message is
   * already durable — it only makes the turn a continuation (see
   * `TurnOptions.continuationParentId`).
   */
  private async startTurn(sessionId: string): Promise<void> {
    const host = this.hosts.get(sessionId);
    if (!host || this.turnRunning(sessionId)) return;
    const texts = this.drainSteer(sessionId);
    const drainedWakes = this.drainWakes(sessionId);
    if (!texts.length && !drainedWakes.length) {
      this.checkQuiescent(sessionId);
      return;
    }
    const text = texts.join("\n");
    // several results can land in one window; the newest names the parent of the
    // replying step. The older ones are still in the view — the model reads them.
    const continuationParentId = drainedWakes[drainedWakes.length - 1];
    const ctl = new AbortController();
    this.controllers.set(sessionId, ctl);
    const cfg = host.config?.();
    let reason = "stop";
    host.onTurnStart?.(text);
    // Bracket the whole dispatch as well as runTurnCore bracketing itself: a turn
    // nobody registered is a turn whose session looks idle — the precondition for
    // a second one starting. Both brackets are depth-counted (turnStarted/
    // turnEnded), so the nesting is safe.
    this.turnStarted(sessionId);
    try {
      // Core ALWAYS drives the turn. A client supplies a sink (how events look),
      // not a turn generator — the old `host.turn` escape hatch let frontends run
      // their own loop inside their renderer, which is what kept the turn, its
      // ownership and its painting tangled together.
      const stream = runTurnCore(sessionId, host.provider(), text, ctl.signal, {
        // THIS owner, not the module default: a daemon driving a steered turn
        // must bracket it in its own registry, or a second client's turn could
        // start on top of it.
        owner: this,
        maxSteps: cfg?.maxSteps,
        source: "steer",
        retryLimit: cfg?.retryLimit,
        compactWarnAt: cfg?.compactWarnAt,
        compactCtxOnlyAt: cfg?.compactCtxOnlyAt,
        projectInstructions: cfg?.projectInstructions,
        config: cfg,
        chat: host.chat,
        ui: host.ui,
        excludeTools: host.excludeTools,
        ...(continuationParentId ? { continuationParentId } : {}),
      });
      for await (const ev of stream) {
        if (ev.type === "done") reason = ev.reason;
        if (!host.sink) continue;
        try {
          // awaited: a sink may be async (ACP notifies over its connection), and
          // an un-awaited promise would reorder updates against the next event.
          await host.sink(ev);
        } catch {
          // a broken renderer must not eat the turn's remaining events
        }
      }
    } catch (e) {
      // Delivery failed: put everything back so it is answered later, and stop
      // retrying until something changes (a new steer, or a new host).
      this.requeueSteer(sessionId, texts);
      this.requeueWakes(sessionId, drainedWakes);
      this.blocked.add(sessionId);
      host.onTurnEnd?.("error", e);
      this.checkQuiescent(sessionId);
      return;
    } finally {
      this.turnEnded(sessionId);
    }
    host.onTurnEnd?.(reason);
    // turnEnded() (inside runTurnCore's finally) already pumped; check again so
    // a waiter that arrived during the last step is not left hanging
    this.checkQuiescent(sessionId);
  }
}

/**
 * The in-process owner every in-process client shares.
 *
 * The daemon (Phase 2) creates its own `TurnOwner` and clients talk to it over
 * a socket instead of calling these; until then this is the one instance a
 * process has, and the bare exports below are its methods.
 */
export const defaultOwner = new TurnOwner();

export const steer = (sessionId: string, text: string): void =>
  defaultOwner.steer(sessionId, text);
export const peekSteer = (sessionId: string): string[] =>
  defaultOwner.peekSteer(sessionId);
export const hasSteer = (sessionId: string): boolean =>
  defaultOwner.hasSteer(sessionId);
export const withdrawSteer = (sessionId: string, index?: number): string | undefined =>
  defaultOwner.withdrawSteer(sessionId, index);
export const drainSteer = (sessionId: string): string[] =>
  defaultOwner.drainSteer(sessionId);
export const requeueSteer = (sessionId: string, texts: string[]): void =>
  defaultOwner.requeueSteer(sessionId, texts);
export const notifyTurn = (sessionId: string, parentId: string): void =>
  defaultOwner.notifyTurn(sessionId, parentId);
export const drainWakes = (sessionId: string): string[] =>
  defaultOwner.drainWakes(sessionId);
export const requeueWakes = (sessionId: string, parentIds: string[]): void =>
  defaultOwner.requeueWakes(sessionId, parentIds);
export const hasPending = (sessionId: string): boolean =>
  defaultOwner.hasPending(sessionId);
export const attachHost = (sessionId: string, host: SessionHost): void =>
  defaultOwner.attachHost(sessionId, host);
export const detachHost = (sessionId: string): void =>
  defaultOwner.detachHost(sessionId);
export const resetWakes = (sessionId: string): void =>
  defaultOwner.resetWakes(sessionId);
export const turnStarted = (sessionId: string): void =>
  defaultOwner.turnStarted(sessionId);
export const turnEnded = (sessionId: string): void =>
  defaultOwner.turnEnded(sessionId);
export const turnRunning = (sessionId: string): boolean =>
  defaultOwner.turnRunning(sessionId);
export const adoptTurnController = (
  sessionId: string,
  ctl: AbortController,
): void => defaultOwner.adoptTurnController(sessionId, ctl);
export const abortTurn = (sessionId: string, reason = "cancelled"): boolean =>
  defaultOwner.abortTurn(sessionId, reason);
export const backgroundStarted = (sessionId: string): void =>
  defaultOwner.backgroundStarted(sessionId);
export const backgroundEnded = (sessionId: string): void =>
  defaultOwner.backgroundEnded(sessionId);
export const backgroundCount = (sessionId: string): number =>
  defaultOwner.backgroundCount(sessionId);
export const isQuiescent = (sessionId: string): boolean =>
  defaultOwner.isQuiescent(sessionId);
export const waitQuiescent = (sessionId: string): Promise<void> =>
  defaultOwner.waitQuiescent(sessionId);
export const releaseSteer = (sessionId: string): string[] =>
  defaultOwner.releaseSteer(sessionId);
