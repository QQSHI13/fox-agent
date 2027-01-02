import {
  appendMessage,
  appendOps,
  applyViewOps,
  getRef,
  getSession,
  kvDelete,
  kvGet,
  kvSet,
  recordUsage,
  type MessageRow,
} from "../store/db.ts";
import { externalizeMedia, prepareMessagesMedia } from "../store/media.ts";
import { estimateTokens } from "../providers/models.ts";
import type {
  ProviderConfig,
  ChatMessage,
  ToolDef,
  ToolCall,
  ChatFn,
  MediaPart,
} from "../providers/types.ts";
import { resolveChat, routeConfig } from "../providers/index.ts";
import {
  classifyProviderError,
  diagnoseProviderError,
  FoxError,
  isTimeout,
  isTruncated,
} from "../core/errors.ts";
import type { AgentEvent } from "../core/events.ts";
import type { Tool, ToolContext, ToolResult, PtyState } from "../core/tool.ts";
import { validateArgs } from "../core/tool.ts";

/**
 * PTY state per SESSION, not per turn: the tmux shell outlives a turn, so a
 * per-turn local made the next turn's `ctx.pty` undefined and ensurePty killed
 * and recreated the live shell (losing cwd/env). Cleared by cleanupPty.
 */
const ptyStates = new Map<string, PtyState>();
import { defaultOwner, type TurnOwner } from "./steer.ts";
import type { Config } from "../core/config.ts";
import { defaultConfig, effectiveConfigPath } from "../core/config.ts";
import type { FoxPlugin } from "../plugins/types.ts";
import { loadPlugins } from "../plugins/load.ts";
import { dirname } from "node:path";
import type { UiBridge } from "../core/ui.ts";
import { buildSystemPrompt, buildRuntimeHeader } from "./prompt.ts";
import {
  renderContext,
  stripEchoedMarkers,
  dropRenderCache,
} from "../context/render.ts";
import {
  projectView,
  visibleNodes,
  retainModelView,
  releaseModelView,
  retainWarmModelView,
} from "../context/view.ts";
import {
  truncateToolResult,
  resolvePresentationCap,
} from "../context/truncate.ts";
import {
  checkBudget,
  sessionContextTokens,
  type BudgetThresholds,
} from "../context/budget.ts";
import { cutHead } from "../core/text.ts";

export interface TurnOptions {
  maxSteps?: number;
  /**
   * Which surface is running this turn ("tui" | "acp"). Cosmetic: it rides the
   * owner protocol so a refusal can name the surface, and is otherwise unused.
   */
  lockKind?: string;
  retryLimit?: number;
  /** fraction at which the header tells the agent to compact (absent = the config's value) */
  compactWarnAt?: number;
  /** fraction at which only `ctx` stays callable (absent = the config's value) */
  compactCtxOnlyAt?: number;
  /** suppress step/retry chatter (subagents) */
  quiet?: boolean;
  /** dependency injection — tests mock the provider here */
  chat?: ChatFn;
  registryOverride?: Map<string, Tool>;
  /**
   * Plugins to run hooks from, bypassing config. Mirrors `registryOverride`: a
   * test injects a plugin object without writing one to disk and pointing a
   * global config at it. When set, config-named plugins are not loaded.
   */
  pluginsOverride?: FoxPlugin[];
  projectInstructions?: string;
  /** full config enables MCP tool merging */
  config?: Config;
  /**
   * Tool names to withhold from the registry for this turn.
   *
   * ACP's `read-only` session mode is the only caller: it drops the tools that
   * mutate the machine rather than prompting per call, which this harness does
   * not do. Applied at registry build, so the withheld tools are absent from
   * both the tool list the model sees and the system prompt's roster.
   */
  excludeTools?: string[];
  /**
   * Interactive host's question bridge, handed to tools as `ctx.ui`. Absent on
   * headless hosts — a tool must not expect it.
   */
  ui?: UiBridge;
  /**
   * Which surface submitted this turn ("tui", "print", "acp", "gateway", "sdk").
   *
   * Reaches `beforeInput` so an input hook can behave differently per frontend —
   * a TUI-only `@file` expansion must not fire on an ACP client that already
   * resolved its own attachments. Defaults to "tui" when absent, which is the
   * only surface that never sets it explicitly.
   */
  source?: string;
  /**
   * Which owner holds this turn's state (queues, registry, controllers).
   *
   * Absent = the in-process default, which is what every in-process client
   * shares. The owner daemon (owner/daemon.ts) passes its own instance so a
   * turn it drives is bracketed in ITS registry — the precondition for a
   * second turn on the same session never starting.
   */
  owner?: TurnOwner;
  /**
   * Set when this turn answers a message that already landed outside any turn
   * (a backgrounded tool result; see loop/steer.ts `notifyTurn`). The user
   * message is NOT appended again — it is in the view — and the step chain
   * starts from this message id so lineage shows the reply answering it.
   */
  continuationParentId?: string;
  /**
   * Assistant prefill for a continuation: the reasoning the model stopped
   * inside of, handed back as the request's last assistant message so it
   * continues the same thought instead of starting it over. Ephemeral (never
   * stored, never part of the cached prefix) — see loop/continue.ts.
   */
  prefill?: string;
  /**
   * Binary attachments for the user message — `@path` media mentions. Stored
   * on the user row (externalized to `media_blobs` like tool media) and sent
   * to the provider as file parts on the user turn.
   */
  media?: MediaPart[];
}

interface StepOutcome {
  text: string;
  calls: ToolCall[];
  /** `cached_tokens` is not optional here: the wire event may omit it (a
   *  plugin's `ChatFn` never heard of caches), so the step folds `?? 0` once
   *  and everything downstream — storage, the status bar — gets a number. */
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    cached_tokens: number;
  } | null;
  finish: string;
  reasoning: string;
}

/**
 * Single token estimator, shared with the render/compact/budget paths.
 *
 * This used to be its own `Math.ceil(s.length / 4)`, a second estimator that
 * disagreed with `estimateTokens` (which is CJK-aware: non-ASCII counts 1) by
 * up to 4x on CJK-dense history. Both write and read sides now agree, so a
 * stored `tokens` figure and a live `nodeTokenEstimate` of the same text can
 * never diverge. The append-side formula is otherwise unchanged.
 */
const estTok = estimateTokens;

/**
 * A queue for events a tool emits while it is still running.
 *
 * Tools are awaited together in a `Promise.all`, so a tool cannot yield into the
 * turn's generator directly — it can only call a callback. This buffers those
 * calls and lets the loop interleave them with the await, which is the difference
 * between a delegated agent's progress appearing live and appearing all at once
 * when it finishes.
 */
class EventQueue {
  private items: AgentEvent[] = [];
  private wake: (() => void) | null = null;
  private closed = false;

  push = (ev: AgentEvent): void => {
    this.items.push(ev);
    this.wake?.();
  };

  /** no more events will arrive; unblocks a pending `ready()` */
  close(): void {
    this.closed = true;
    this.wake?.();
  }

  drain(): AgentEvent[] {
    const out = this.items;
    this.items = [];
    return out;
  }

  /** resolves when something is queued or the queue closes */
  ready(): Promise<void> {
    if (this.items.length || this.closed) return Promise.resolve();
    return new Promise<void>((resolve) => {
      this.wake = () => {
        this.wake = null;
        resolve();
      };
    });
  }

  get done(): boolean {
    return this.closed && this.items.length === 0;
  }
}

/**
 * Sent as the final user message when a cut-off answer is resumed.
 *
 * The partial text goes back as an assistant prefill, so the model is already
 * standing where it stopped; this says what to do about it. Without it models
 * tend to restart the answer or open with an apology for the interruption,
 * which reads as a brand-new reply glued onto a stopped one.
 *
 * Every bundled format accepts the shape (assistant content + user follow-up),
 * which is why resuming is implemented here in the loop rather than once per
 * provider: a plugin `ChatFn` gets the same behaviour for free.
 */
const RESUME_PROMPT =
  "(the provider connection dropped mid-answer — continue the same answer from exactly where it stopped. " +
  "Do not repeat, rephrase, or summarize what you already wrote, and do not mention the interruption.)";

/**
 * A wait longer than this is a metered window ("resets in 2h 48m"), not a hiccup.
 * Backoffs top out at 60s, so anything past the floor came from the provider's
 * own Retry-After / reset time and deserves to be announced.
 */
const QUOTA_WAIT_FLOOR_MS = 2 * 60_000;
/**
 * Ceiling on any single wait. A reset time is trusted, not obeyed blindly: a
 * mis-parsed duration ("resets in 1s" on a clock skew, a body quoting a
 * different unit) must not park a turn for hours. Five hours covers the longest
 * rolling window the providers in use actually have.
 */
const MAX_WAIT_MS = 5 * 3_600_000;

/** `2h 48m`, `45s`, `1h` — a wait big enough that the user is owed a number. */
function formatWait(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m${s % 60 ? ` ${s % 60}s` : ""}`;
  const h = Math.floor(m / 60);
  return `${h}h${m % 60 ? ` ${m % 60}m` : ""}`;
}

/**
 * Drain one model step, streaming text/reasoning through to the consumer,
 * accumulating everything, and retrying retriable provider errors.
 *
 * Two failure shapes are handled differently, because they need different
 * recovery:
 *
 * - Nothing streamed yet, or a tool call was already in flight: the request is
 *   retried from zero. Replaying a half-received tool call would hand the model
 *   arguments that were never sent.
 * - Text streamed and the stream was then CUT OFF (a `TruncatedStreamError`,
 *   or any retriable transport failure after output): the request is RESUMED
 *   instead of restarted. The partial answer is fed back as an assistant
 *   prefill and the model continues from its last character, so the user keeps
 *   the work already done and does not pay to re-read it. A restart used to be
 *   the only recovery, which silently threw away a long answer and regenerated
 *   it — the "it just starts over / never continues" report.
 *
 * Retries and resumes share one budget (`retryLimit`): `n` counts attempts, so
 * two retries are two recoveries, whichever shape they take.
 */
async function* drainStep(
  chat: ChatFn,
  cfg: ProviderConfig,
  messages: ChatMessage[],
  toolDefs: ToolDef[],
  signal: AbortSignal | undefined,
  retryLimit: number,
): AsyncGenerator<AgentEvent, StepOutcome> {
  const acc: StepOutcome = {
    text: "",
    calls: [],
    usage: null,
    finish: "",
    reasoning: "",
  };

  // The request body for the next attempt. A resume appends the partial answer
  // plus RESUME_PROMPT; a restart goes back to the caller's own messages.
  let attemptMessages: ChatMessage[] = messages;
  /** the current attempt continues `acc` rather than replacing it */
  let continuing = false;
  /**
   * A metered window is waited out at most ONCE per step.
   *
   * `retryLimit` counts attempts, and a quota reset can consume far more time
   * than every other failure combined: three retries against a 2h48m window
   * would park the turn for over eight hours. The window reopening is the fix,
   * so one wait is right and a second is pointless — if the endpoint still
   * refuses after its own reset it is not going to fix itself by waiting again,
   * and the user needs the error rather than a longer silence.
   */
  let waitedQuota = false;

  const attempt = async function* (): AsyncGenerator<AgentEvent> {
    for await (const ev of chat(cfg, attemptMessages, toolDefs, signal)) {
      if (ev.type === "reasoning") {
        acc.reasoning += ev.delta;
        yield { type: "reasoning", delta: ev.delta };
      } else if (ev.type === "text") {
        acc.text += ev.delta;
        yield { type: "text", delta: ev.delta };
      } else if (ev.type === "tool_call") acc.calls.push(ev.call);
      else if (ev.type === "usage") {
        // A continuation is billed separately, and its completion tokens are
        // ADDITIONAL to the ones the cut-off attempt already produced. Prompt
        // tokens are the last request's window (which is what the status bar
        // and the budget mean), so only completion sums.
        const priorCompletion = continuing
          ? (acc.usage?.completion_tokens ?? 0)
          : 0;
        acc.usage = {
          prompt_tokens: ev.prompt_tokens,
          completion_tokens: ev.completion_tokens + priorCompletion,
          cached_tokens: ev.cached_tokens ?? 0,
        };
      } else if (ev.type === "done") acc.finish = ev.reason;
    }
  };

  for (let n = 0; ; n++) {
    try {
      if (n > 0 && !continuing) {
        // a RESTART re-streams from zero — a kept accumulator duplicated
        // reasoning into the persisted think node
        acc.text = "";
        acc.calls = [];
        acc.usage = null;
        acc.finish = "";
        acc.reasoning = "";
      }
      for await (const ev of attempt()) yield ev;
      return acc;
    } catch (e) {
      // ORDER MATTERS: an idle timeout is not a user interrupt. It must fall
      // through to the retry path below, so test it before the abort checks.
      // And only OUR abort counts: an HTTP client that throws AbortError for
      // its own reasons (internal timeout, connection reuse) must not end the
      // turn "aborted" — so the check gates on the signal, not the name.
      if (!isTimeout(e) && signal?.aborted) {
        // keep whatever streamed before the interrupt; caller persists it
        return { ...acc, finish: "aborted" };
      }
      const pe = classifyProviderError(e);
      const truncated = isTruncated(e);
      const emitted = acc.text.length > 0 || acc.calls.length > 0;
      // A partial answer with no tool call in flight is RESUMED from its last
      // character. Tool calls disqualify it: their arguments arrive as one JSON
      // blob, and a cut-off blob is not something to "continue".
      //
      // This is also why the old `emitted` guard is gone. Its rule — never retry
      // after text, because re-streaming duplicates what the user watched — was
      // about RESTARTING. A resume appends to the partial answer instead, so
      // there is nothing to duplicate; blocking it would strand a half-written
      // answer. A cut-off stream that carried a tool call is the one case that
      // still restarts (hence `truncated` in the guard), because that call's
      // arguments were never fully delivered.
      const canContinue = acc.text.length > 0 && acc.calls.length === 0;
      if (
        !pe.retriable ||
        n >= retryLimit ||
        (emitted && !canContinue && !truncated)
      ) {
        if (emitted) return { ...acc, finish: `error: ${pe.message}` }; // keep partials
        throw pe;
      }
      const resume = emitted && canContinue;
      continuing = resume;
      attemptMessages = resume
        ? [
            ...messages,
            { role: "assistant", content: acc.text },
            { role: "user", content: RESUME_PROMPT },
          ]
        : messages;
      // Backoff: honor the provider's own Retry-After when it sent one, else
      // exponential with a LONG ceiling. The old ceiling was 8s, which is far
      // too short for the failures that actually need waiting — a quota window
      // resetting, a gateway shedding load — so the retries burned out inside a
      // few seconds and reported a permanent failure. A resume waits the same
      // way: a socket that just dropped may need a moment before the endpoint
      // will take the connection again.
      const backoff =
        Math.min(60_000, 1_000 * 2 ** n) + Math.floor(Math.random() * 500);
      // A metered window ("resets in 2h 48m") legitimately wants a wait far past
      // any backoff ceiling, and retrying early just burns an attempt on a
      // request the endpoint will refuse again. Honor the reset ONCE, and cap it
      // so a mis-parsed duration cannot park the turn for a day.
      const asked = pe.retryAfterMs;
      const quota = asked !== undefined && asked > QUOTA_WAIT_FLOOR_MS;
      if (quota && waitedQuota) {
        // Already waited out one window and the endpoint still refuses: waiting
        // another full window is not recovery, it is a longer silence.
        if (emitted) return { ...acc, finish: `error: ${pe.message}` };
        throw pe;
      }
      if (quota) waitedQuota = true;
      const delay =
        asked !== undefined ? Math.min(asked, MAX_WAIT_MS) : backoff;
      yield {
        type: "retry",
        attempt: n + 1,
        delay_ms: delay,
        error: resume
          ? `${pe.message} — resuming the answer from where it stopped`
          : pe.message,
      };
      // A long quota wait is not a hiccup: say so in the transcript, because the
      // status bar's elapsed clock alone reads like a hang. ESC still lands —
      // the sleep below is abort-aware.
      if (quota) {
        yield {
          type: "warn",
          message: `waiting ${formatWait(delay)} for the provider's limit to reset — esc cancels`,
        };
      }
      // abort-aware sleep: ESC during a long backoff (anything up to the 60s
      // ceiling) must not wait the whole delay out before the interrupt lands
      if (signal) {
        await new Promise<void>((resolve) => {
          const onAbort = () => {
            clearTimeout(t);
            signal.removeEventListener("abort", onAbort); // a completed backoff must not leave the listener attached
            resolve();
          };
          const t = setTimeout(onAbort, delay);
          signal.addEventListener("abort", onAbort, { once: true });
        });
      } else await Bun.sleep(delay);
    }
  }
}

function safeParseArgs(s: string): { args: any; error?: string } {
  if (!s || !s.trim()) return { args: {} };
  try {
    return { args: JSON.parse(s) };
  } catch {
    return { args: null, error: `invalid JSON arguments` };
  }
}

function missingRequired(def: ToolDef, args: any): string | null {
  return validateArgs(def.name, def, args);
}

/**
 * How much of a tool call's arguments rides on tool_start/tool_end.
 *
 * The store keeps the full arguments (the assistant node's tool_calls JSON),
 * but events are a live display + protocol path: ACP's rawInput and the TUI's
 * expandable head both read them. Capping at 200 chars truncated mid-JSON so
 * often that streaming clients routinely showed different content than the
 * settled transcript. 4_000 matches the TUI expanded-view cap (argsFull), so
 * streaming and settled show the same content for everything but giant calls,
 * while a 100KB `write` still doesn't ride every event.
 */
const EVENT_ARGS_CAP = 4_000;
function eventArgs(args: string): string {
  return args.length > EVENT_ARGS_CAP ? args.slice(0, EVENT_ARGS_CAP) : args;
}

async function execToolCall(
  call: ToolCall,
  tools: Map<string, Tool>,
  tctx: ToolContext,
): Promise<ToolResult> {
  const tool = tools.get(call.name);
  if (!tool) {
    return { ok: false, output: `error: unknown tool ${call.name}` };
  }

  const { args, error: parseErr } = safeParseArgs(call.arguments);
  if (parseErr) {
    return {
      ok: false,
      output: `error: ${parseErr} for ${call.name}; send valid JSON matching the schema`,
    };
  }
  const reqErr = missingRequired(tool.def, args);
  if (reqErr) {
    return { ok: false, output: `error: ${reqErr}` };
  }

  try {
    const r = await tool.run(args, tctx);
    const result = typeof r === "string" ? { ok: true, output: r } : r;
    // The result reaches the store WHOLE; the presentation cap (applied below,
    // after appendMessage) is a revertible view op — ctx restore brings back the
    // full text. No tail-cap here: discarding before the store would make it
    // non-revertible, which is the bug this refactor removes.
    //
    // `uncapped` MUST ride along. Rebuilding the result from a fixed set of
    // fields silently dropped it, so the turn loop never saw the flag and
    // presented exec `full: true` / read's explicit limit truncated — the exact
    // behaviour those flags exist to prevent, and invisible because the stored
    // row was still whole.
    return {
      ok: result.ok,
      output: result.output,
      media: result.media,
      uncapped: result.uncapped,
    };
  } catch (e) {
    return { ok: false, output: `error: ${(e as Error).message}` };
  }
}

function fallbackConfig(cfg: ProviderConfig, opts: TurnOptions): Config {
  return defaultConfig({
    model: cfg.model,
    baseUrl: cfg.baseUrl,
    apiKey: cfg.apiKey,
    provider: cfg.provider ?? "openai-compatible",
    maxSteps: opts.maxSteps ?? 0, // 0 = no cap
    retryLimit: opts.retryLimit ?? 3,
    compactWarnAt: opts.compactWarnAt ?? 0.8,
    compactCtxOnlyAt: opts.compactCtxOnlyAt ?? 0.9,
    requestTimeoutMs: cfg.requestTimeoutMs ?? 120_000,
    projectInstructions: "",
  });
}

/**
 * Run one plugin hook, converting any failure into a warning.
 *
 * Every hook goes through here, and that is the whole contract: a plugin is
 * third-party code running inside fox-agent's turn loop, so a hook that throws must
 * cost the user a `warn` line and nothing else. Without this, a plugin with a
 * typo in `afterTool` would reject the `Promise.all` in the tool step and take
 * down a turn that had already done real work.
 *
 * `warn` is a callback rather than a yield because `afterTool` is called from
 * inside that `Promise.all` closure, where yielding is not possible — the
 * existing `EventQueue` is how a tool already reports mid-flight.
 */
async function runHook<T>(
  plugin: FoxPlugin,
  which: string,
  fn: () => T | Promise<T>,
  warn: (message: string) => void,
): Promise<T | null> {
  try {
    return await fn();
  } catch (e) {
    warn(
      `plugin '${plugin.name}' ${which} failed: ${(e as Error).message.slice(0, 200)}`,
    );
    return null;
  }
}

/**
 * Resolve when `signal` aborts (immediately if it already has). Used to race a
 * tool batch so an interrupt is not held hostage by a tool that never checks
 * `ctx.signal`.
 */
function whenAborted(signal: AbortSignal | undefined): {
  promise: Promise<void>;
  dispose: () => void;
} {
  if (!signal)
    return { promise: new Promise<void>(() => {}), dispose: () => {} };
  if (signal.aborted) return { promise: Promise.resolve(), dispose: () => {} };
  let onAbort: (() => void) | undefined;
  const promise = new Promise<void>((resolve) => {
    onAbort = () => resolve();
    signal.addEventListener("abort", onAbort, { once: true });
  });
  return {
    promise,
    // The tools usually win the race, and the listener used to stay attached
    // until the turn's signal died: one leak per step, for the whole turn.
    dispose: () => {
      if (!onAbort) return;
      signal.removeEventListener("abort", onAbort);
      onAbort = undefined;
    },
  };
}

/**
 * Run one turn. Brackets the work with the steer layer's turn registry, so a
 * steer that arrives while nothing is running can be recognised as "needs a
 * turn of its own" rather than sitting in the queue until the user happens to
 * type something (see ./steer.ts for the history of that bug).
 *
 * The registry call sits INSIDE the generator body on purpose: an async
 * generator does not run until it is first iterated, and `for await` runs the
 * `finally` on early exit, so a turn is registered for exactly as long as
 * someone is consuming it.
 */
export async function* runTurnCore(
  sessionId: string,
  cfg: ProviderConfig,
  userText: string,
  signal?: AbortSignal,
  opts: TurnOptions = {},
): AsyncGenerator<AgentEvent> {
  const owner = opts.owner ?? defaultOwner;
  owner.turnStarted(sessionId);
  // The full-content projection is worth keeping resident for the whole turn
  // (every step re-renders it), and the session a host is working on is worth
  // keeping BETWEEN turns too: releasing to zero made every turn start pay a
  // cold rebuild of what the last one had just built (measured 35 ms at 12k
  // messages: projectView + viewPairing + estimateViewTokens + renderContext).
  //
  // Two mechanisms, deliberately separate: the COUNTED retention protects the
  // ACTIVE turn against LRU churn (a host may nest turns), the single warm pin
  // protects the session between turns. A turn for another session moves the
  // pin and drops the previous one, so switching still frees what it must.
  retainModelView(sessionId);
  const prevWarm = retainWarmModelView(sessionId);
  // the assembled-history cache holds one session's whole visible transcript:
  // keep it while the host stays on that session, drop it when the pin moves
  if (prevWarm !== sessionId) dropRenderCache();
  try {
    yield* turnBody(sessionId, cfg, userText, signal, opts);
  } finally {
    owner.turnEnded(sessionId);
    // releases the turn's retention; the warm pin keeps the projection (and the
    // assembled history) resident for the NEXT turn, so its first step is warm
    releaseModelView(sessionId);
  }
}

async function* turnBody(
  sessionId: string,
  cfg: ProviderConfig,
  rawUserText: string,
  signal?: AbortSignal,
  opts: TurnOptions = {},
): AsyncGenerator<AgentEvent> {
  const session = getSession(sessionId);
  if (!session) throw new FoxError(`no session ${sessionId}`);
  const owner = opts.owner ?? defaultOwner;

  const chat = opts.chat ?? resolveChat;
  const effCfg = opts.config ?? fallbackConfig(cfg, opts);
  let setupWarnings: string[];
  let tools: Map<string, Tool>;
  let agents = effCfg.agents;
  let plugins: FoxPlugin[] = opts.pluginsOverride ?? [];
  if (opts.registryOverride) {
    tools = opts.registryOverride;
    // an override skips buildRegistry, so config-named plugins are loaded here —
    // otherwise a test that injects a registry would silently lose every hook
    if (!opts.pluginsOverride && effCfg.plugins?.length) {
      const res = await loadPlugins(
        effCfg.plugins,
        dirname(effectiveConfigPath()),
      );
      plugins = res.plugins;
      setupWarnings = [...(effCfg.warnings ?? []), ...res.warnings];
      // buildRegistry registers plugin providers; the override path must too,
      // or provider=<plugin> throws unknown-provider here but works in prod.
      // registerPluginProviders is the one shared copy of the rule.
      const { registerPluginProviders } = await import("../tools/index.ts");
      registerPluginProviders(plugins);
    } else {
      setupWarnings = [...(effCfg.warnings ?? [])];
    }
  } else {
    // DYNAMIC, and that is load-bearing. A static import here closes a cycle:
    //
    //   repl.ts -> steer.ts -> turn.ts -> tools/index.ts -> plugins/bundled.ts -> repl.ts
    //
    // Import repl first (as test/repl.test.ts and any `import {replRun}` caller
    // does) and the chain re-enters repl.ts while it is still evaluating, so
    // bundled.ts's `{ def: replDef }` hits the TDZ:
    // "Cannot access 'replDef' before initialization". The binary never saw it
    // because it loads cli.ts first, which reaches tools/index.ts from the other
    // direction — so every bundled-plugin unit test was broken while the product
    // worked, which is the worst way for a cycle to fail.
    //
    // Deferring this one edge keeps turn.ts from eagerly pulling the tool
    // registry (and through it every bundled plugin) into its own load.
    const { buildRegistry } = await import("../tools/index.ts");
    const built = await buildRegistry(
      effCfg,
      opts.excludeTools ? new Set(opts.excludeTools) : undefined,
    );
    tools = built.tools;
    setupWarnings = built.warnings;
    // plugin-packed delegation targets ride along: `task` reads this table,
    // so a packed remote agent is delegable with no config file
    agents = built.agents;
    if (!opts.pluginsOverride) plugins = built.plugins;
  }
  // markers off = ctx has no addresses to edit; the prompt gates itself on
  // the live registry, so removing the tool here removes the doctrine too
  if (effCfg.contextMarkers === false) {
    tools.delete("ctx");
  }
  const toolDefs = [...tools.values()].map((t) => t.def);
  const hooked = plugins.filter((p) => p.hooks);

  // Declared before `beforeInput` because that hook warns through the same
  // queue as every other hook — the drain below runs before the first yield.
  const quiet = opts.quiet ?? false;
  // Warnings a hook raises after the turn's first yield cannot be yielded from
  // where they happen (`afterTool` runs inside a Promise.all), so they queue here
  // and drain at the next point the loop is yielding anyway.
  const pendingWarnings: string[] = [];
  const hookWarn = (message: string) => {
    if (!quiet) pendingWarnings.push(message);
  };

  // `beforeInput`: the one hook that can rewrite what the user typed. It runs
  // BEFORE the user node is appended, so the rewritten text is what gets
  // stored, what the transcript shows, and what the model reads — there is no
  // "the model saw something else" case to explain later.
  //
  // Continuation turns skip it: there is no user input to rewrite — the turn
  // answers a message that already landed (a backgrounded tool result).
  //
  // Chained in load order: each plugin sees the previous one's text, so two
  // plugins that both expand something compose instead of fighting. `abort` is
  // sticky — once one plugin refuses the turn, a later one cannot resurrect it.
  let userText = rawUserText;
  if (
    opts.continuationParentId === undefined &&
    hooked.some((p) => p.hooks?.beforeInput)
  ) {
    // getRef is the cheapest "has this session ever been written" probe: it is
    // null until the first message, and the first-turn flag is what lets an
    // input hook greet, seed context, or stay quiet on later turns.
    const isFirstTurn = getRef(sessionId) === null;
    for (const p of hooked) {
      if (!p.hooks?.beforeInput) continue;
      const patch = await runHook(
        p,
        "beforeInput",
        () =>
          p.hooks!.beforeInput!({
            sessionId,
            cwd: session.cwd,
            text: userText,
            source: opts.source ?? "tui",
            isFirstTurn,
          }),
        hookWarn,
      );
      if (!patch) continue;
      if (typeof patch.abort === "string") {
        // a vetoed turn stores nothing and answers with the plugin's reason, so
        // a guard can explain itself without polluting the transcript
        if (!quiet)
          for (const w of pendingWarnings.splice(0))
            yield { type: "warn", message: w };
        yield { type: "done", reason: patch.abort };
        return;
      }
      if (typeof patch.text === "string") userText = patch.text;
    }
    if (!quiet)
      for (const w of pendingWarnings.splice(0))
        yield { type: "warn", message: w };
  }

  // A continuation turn answers a message that landed outside any turn (an
  // auto-backgrounded tool result): that message is already in the view, so
  // appending a user node would duplicate it. The step chain starts from the
  // landed message instead, so the lineage shows what the reply answers.
  let userNodeSeq = 0;
  // null for a continuation with no landed parent (`/continue` on an empty
  // session): the chain starts from nothing rather than a bogus id.
  let stepParentId: string | null;
  if (opts.continuationParentId !== undefined) {
    stepParentId = opts.continuationParentId || null;
  } else {
    const userMedia = opts.media?.length ? opts.media : undefined;
    const userNode = appendMessage(sessionId, {
      parent_id: null,
      role: "user",
      content: userText,
      // rows store REFS, not base64: externalizeMedia moves the bytes into
      // media_blobs (same contract as tool media), so caches stay small
      media: userMedia
        ? JSON.stringify(externalizeMedia(sessionId, userMedia))
        : undefined,
      tokens: estTok(userText) + (userMedia?.length ?? 0) * 1500,
    });
    userNodeSeq = userNode.seq;
    stepParentId = userNode.id;
  }

  // PTY state lives in the module-level map (one per session).

  // 0 means no cap — a turn ends when the model stops calling tools, not when
  // a counter runs out. The guard below only fires for a positive limit.
  const maxSteps = opts.maxSteps ?? 0;
  // Presentation budget for one tool result in the VIEW. 0 disables the
  // truncation op entirely; the stored row is whole either way, so this only
  // decides how much of it the model and transcript read by default.
  const presentationCap = resolvePresentationCap(effCfg);
  // Compaction policy resolves config-first, option-second, so a host that
  // passes `config` (every host does) cannot silently lose a threshold by
  // forgetting to forward one field.
  const thresholds: BudgetThresholds = {
    warnAt: opts.compactWarnAt ?? effCfg.compactWarnAt,
    ctxOnlyAt: opts.compactCtxOnlyAt ?? effCfg.compactCtxOnlyAt,
  };

  // Every provider request identifies itself and its conversation through the
  // one router (see routeConfig) — the same one a plugin's summary call uses,
  // so a gateway/cache sees this turn and a compaction fold as one session.
  const reqCfg = routeConfig(cfg, sessionId);

  // surface MCP, plugin and config warnings once, at the top of the turn
  if (!quiet) for (const w of setupWarnings) yield { type: "warn", message: w };
  // the user message now has a seq — emit it so a live UI stamps the [N] marker
  // on the in-flight user line instead of waiting for the turn to settle.
  // Continuation turns appended no user message, so there is nothing to stamp.
  if (userNodeSeq > 0 && !quiet)
    yield { type: "user", seq: userNodeSeq, text: userText };

  /** Fire onTurnEnd everywhere the loop ends; the done event goes out after. */
  const endTurn = async (reason: string, steps: number) => {
    for (const p of hooked) {
      if (!p.hooks?.onTurnEnd) continue;
      await runHook(
        p,
        "onTurnEnd",
        () => p.hooks!.onTurnEnd!({ sessionId, reason, steps }),
        hookWarn,
      );
    }
    return { type: "done" as const, reason };
  };

  // A steer parked while the provider call was in flight is drained at the next
  // step boundary — but an interrupt ends the turn WITHOUT reaching that boundary,
  // silently dropping the user's message. Persisting it here (as a real user node,
  // parented like a steered message) keeps it in the context so it is answered on
  // the next turn instead of vanishing. Called on every abort exit path.
  // Returns true when it drained at least one steer (so the caller can decide to
  // answer it now rather than leave it for a later turn).
  const persistParkedSteers = (parentId: string | null): boolean => {
    let drained = false;
    for (const text of owner.drainSteer(sessionId)) {
      drained = true;
      appendMessage(sessionId, {
        parent_id: parentId,
        role: "user",
        content: text,
        tokens: estTok(text),
      });
    }
    // Wakes are not persisted — their messages already landed, that is the
    // point — but an ending turn must not swallow them either: put them back
    // so `turnEnded`'s pump starts the continuation turn that reads them.
    const parked = owner.drainWakes(sessionId);
    if (parked.length) {
      drained = true;
      owner.requeueWakes(sessionId, parked);
    }
    return drained;
  };

  for (const p of hooked) {
    if (!p.hooks?.onTurnStart) continue;
    await runHook(
      p,
      "onTurnStart",
      () =>
        p.hooks!.onTurnStart!({
          sessionId,
          cwd: session.cwd,
          model: cfg.model,
          userText,
        }),
      hookWarn,
    );
  }
  if (!quiet)
    for (const w of pendingWarnings.splice(0))
      yield { type: "warn", message: w };

  // `onSessionStart` fires when this turn's user message is the session's first,
  // which is exactly `seq === 1` — no extra state to keep, and it stays correct
  // for a session resumed in a new process.
  if (userNodeSeq === 1) {
    for (const p of hooked) {
      if (!p.hooks?.onSessionStart) continue;
      await runHook(
        p,
        "onSessionStart",
        () =>
          p.hooks!.onSessionStart!({
            sessionId,
            cwd: session.cwd,
            model: cfg.model,
          }),
        hookWarn,
      );
    }
    if (!quiet)
      for (const w of pendingWarnings.splice(0))
        yield { type: "warn", message: w };
  }

  // the parent of each step's assistant node was set where the turn's first
  // message landed: the user node for a normal turn, the already-landed result
  // message for a continuation

  for (let step = 1; ; step++) {
    if (signal?.aborted) {
      persistParkedSteers(stepParentId); // a steer parked mid-call must survive the interrupt
      yield await endTurn("aborted", step);
      return;
    }

    // the cap gates BEFORE steering and compaction: a steered message drained
    // here would be persisted as a user node and then left unanswered when
    // the turn ends on the cap, and a compaction would spend a billable
    // summarization call on a turn that is about to stop anyway
    if (maxSteps > 0 && step > maxSteps) {
      // A steer parked while the LAST permitted step's tool ran is still queued
      // here: the drain above only runs when there IS a step to drain it into.
      // Without this it was stranded forever — nobody drained it, the TUI kept
      // rendering "steering 1/1" under a turn that had already ended, and some
      // later turn answered it (or never did). Same persist an abort takes.
      persistParkedSteers(stepParentId);
      appendMessage(sessionId, {
        parent_id: null,
        role: "system",
        content: `fox-agent: step limit (${maxSteps}) reached mid-turn`,
        tokens: 16,
      });
      yield { type: "warn", message: `step limit ${maxSteps} reached` };
      yield await endTurn("max_steps", step);
      return;
    }

    // Mid-turn steering (ctrl+s in the TUI): parked user text becomes a real
    // user message here, at a step boundary — never mid-tool-call, where it
    // would split a call/result pair. A wake (a backgrounded result that just
    // landed) needs no new message — it only moves the chain parent to the
    // landed result, which the next call's request will then contain.
    for (const text of owner.drainSteer(sessionId)) {
      const node = appendMessage(sessionId, {
        parent_id: stepParentId,
        role: "user",
        content: text,
        tokens: estTok(text),
      });
      stepParentId = node.id;
      if (!quiet) yield { type: "steered", text };
    }
    for (const parentId of owner.drainWakes(sessionId)) stepParentId = parentId;

    // Measure context size ONCE this step and share it with the header —
    // re-walking the view here would compute the same number twice.
    if (!quiet) yield { type: "step", n: step };

    // The context measure for the header and the ctx-only rail. Nothing here
    // compacts on its own: the harness reports the window and, past
    // ctxOnlyAt, takes tools away. A plugin's `beforeContext` hook (below) may
    // still return view ops — they are applied before renderContext, so the
    // request that goes out already reflects them. This is the pre-patch measure
    // the stage is decided on.
    const ctxTokens = sessionContextTokens(sessionId);

    // With no auto-fold the ctxOnly rail is the enforcement point: every tool
    // except `ctx` is disabled until the agent shrinks the window itself.
    const budget = checkBudget(sessionId, cfg.model, thresholds, ctxTokens);
    const ctxOnly = budget.stage === "ctxOnly";
    // `ctx` is the way out, so it is the one tool that survives the gate. A
    // registry without ctx (a reduced subagent) keeps everything instead of
    // being left with no callable tool at all — a locked door with no key is
    // worse than a full window.
    const callableTools: ToolDef[] =
      ctxOnly && tools.has("ctx") ? [tools.get("ctx")!.def] : toolDefs;
    // Step-stable by construction: identity, project instructions, tool roster
    // and doctrine. Nothing in here moves between steps, which is what lets the
    // provider cache it (loop/prompt.ts buildSystemPrompt).
    const sysPrompt = buildSystemPrompt({
      tools: callableTools,
      projectInstructions: opts.projectInstructions ?? "",
      // read off the config, not a TurnOptions field: every host (ACP, gateway,
      // SDK, CLI) already passes the whole config, and a skill list is not
      // per-turn state the way maxSteps is — threading it would have meant the
      // same line added to nine call sites that already forward `config`.
      skills: effCfg.skillList,
    });
    // `beforeContext`: the ONE hook that changes what the model sees on THIS
    // step. It runs before `renderContext` and hands back view ops, which are
    // appended before projection — so a compaction written here lands now
    // instead of a step later, which is all `beforeLLMCall` could ever do.
    //
    // Why ops rather than a message array: `projectView` recomputes orphans
    // after applying them, so hiding an assistant turn also hides its
    // now-unpaired results and restoring brings them back. The request stays
    // well-formed whatever a plugin does, and the effect is undoable because
    // it is an appended op, not a destructive rewrite.
    //
    // The node list is built ONCE per step and shared by every hook: it copies
    // every visible body's text, so rebuilding it per plugin was an O(history
    // bytes) allocation per hook. Built lazily — a step with no such plugin
    // pays nothing.
    let hookNodes: {
      seq: number;
      role: string;
      content: string;
      tokens: number;
    }[] | null = null;
    const contextNodes = () => {
      if (!hookNodes)
        hookNodes = visibleNodes(projectView(sessionId)).map((n) => ({
          seq: n.msg.seq,
          role: n.msg.role,
          content: n.content,
          tokens: n.msg.tokens,
        }));
      return hookNodes;
    };
    for (const p of hooked) {
      if (!p.hooks?.beforeContext) continue;
      const patch = await runHook(
        p,
        "beforeContext",
        () =>
          p.hooks!.beforeContext!({
            sessionId,
            step,
            budget: {
              reported: budget.reported,
              limit: budget.limit,
              ratio: budget.ratio,
              stage: budget.stage,
            },
            nodes: contextNodes(),
            provider: reqCfg,
            chat,
            config: effCfg,
          }),
        hookWarn,
      );
      if (!patch?.ops?.length) continue;
      // the ops just landed: the next hook must see the post-patch view
      hookNodes = null;
      // stamp a derived compaction so replay can tell it from a deliberate
      // `ctx` edit (see ReplaceOp.version)
      const ops = patch.policyVersion
        ? patch.ops.map((o) =>
            o.kind === "replace" ? { ...o, version: patch.policyVersion } : o,
          )
        : patch.ops;
      // Route through applyViewOps so the ops land on the undo stack.
      // applyViewOps also clears the redo branch, as a new step must.
      applyViewOps(sessionId, ops, "plugin");
    }

    const messages = renderContext(sessionId, sysPrompt, {
      markers: effCfg.contextMarkers !== false,
      // Only the continuation's FIRST step carries the prefill: a later step
      // has its own assistant turn already in the log, and re-sending the
      // stale prefill would push the history out of shape.
      ...(step === 1 && opts.prefill ? { prefill: opts.prefill } : {}),
      // everything that moves — cwd, date, model, version, todos, and the
      // budget figure, which moves EVERY step — rides in the tail
      trailing: buildRuntimeHeader({
        sessionId,
        cwd: session.cwd,
        model: cfg.model,
        provider: { name: cfg.label, format: cfg.provider },
        tools: callableTools,
        // the agent manages its own window, so it gets the same number the status
        // bar shows: the provider's own report, never an estimate
        budget,
      }),
    });

    // Media hydration is REQUEST-SCOPED: renderContext (and its caches) retain
    // only blob refs, so the base64 for every attachment in history would
    // otherwise be rebuilt and pinned for the whole session. Here, once per
    // step, refs become bytes just before the request is built — and the
    // hydrated copies die with the step. `beforeLLMCall` hooks see the same
    // hydrated request they did when media was stored inline.
    //
    // It also SHRINKS those bytes for the wire (see core/image.ts): the request
    // body is base64 JSON, so a screenshot-heavy session overruns the
    // endpoint's body cap and the turn dies with `HTTP 413` — measured 69.1 MB
    // of base64 against a 64 MiB cap in one real session. PNG goes lossless
    // WebP, JPEG goes q90, and the stored blob keeps the original.
    const hydratedMessages = await prepareMessagesMedia(
      sessionId,
      messages,
      effCfg.mediaWebp !== false,
    );

    // `beforeLLMCall`: additive only. The patch appends to the system message
    // rather than replacing the array, so `renderContext`'s invariant — every
    // assistant tool_call followed by its tool_result — cannot be broken by a
    // plugin. `messages` is passed for the hook to *decide* with.
    for (const p of hooked) {
      if (!p.hooks?.beforeLLMCall) continue;
      const patch = await runHook(
        p,
        "beforeLLMCall",
        () =>
          p.hooks!.beforeLLMCall!({
            sessionId,
            step,
            messages: hydratedMessages,
            tools: callableTools,
          }),
        hookWarn,
      );
      const extra = patch?.appendSystem;
      if (typeof extra !== "string" || !extra.trim()) continue;
      // the system message is index 0 by construction in renderContext; appending
      // there keeps the prompt deterministic per step, so caching still works
      if (hydratedMessages[0]?.role === "system")
        hydratedMessages[0].content += `\n\n${extra.trim()}`;
      else hydratedMessages.unshift({ role: "system", content: extra.trim() });
    }
    if (!quiet)
      for (const w of pendingWarnings.splice(0))
        yield { type: "warn", message: w };

    let outcome: StepOutcome;
    try {
      outcome = yield* drainStep(
        chat,
        reqCfg,
        hydratedMessages,
        callableTools,
        signal,
        opts.retryLimit ?? 3,
      );
    } catch (e) {
      const pe = classifyProviderError(e);
      // the transcript gets the short line PLUS the diagnosis (what went wrong
      // and what to do); the full text/stack goes to messages.error so a bug is
      // still recoverable from the session
      const diag = diagnoseProviderError(pe.message, pe.status);
      const explained = diag
        ? `${pe.message} — ${diag.cause}; ${diag.fix}`
        : pe.message;
      appendMessage(sessionId, {
        parent_id: null,
        role: "system",
        content: `fox-agent: provider error: ${explained}`,
        tokens: 24,
        error: pe.detail ?? pe.message,
      });
      yield await endTurn(`error ${pe.message}`, step);
      return;
    }

    // weak models open their reply by echoing the [N] marker they saw on every
    // message; storing it would render "[13] [12] …" next step and feed the loop
    if (outcome.text) outcome.text = stripEchoedMarkers(outcome.text);

    if (outcome.finish === "aborted") {
      // esc interrupts mid-stream: keep whatever the model had produced so far —
      // a partial answer is real work, and dropping it on an interrupt used to
      // lose the turn's only output. The think block is saved too (it streams
      // before the reply and is just as much partial state as the text).
      if (outcome.reasoning.trim()) {
        appendMessage(sessionId, {
          parent_id: stepParentId,
          role: "think",
          content: outcome.reasoning,
          tokens: estTok(outcome.reasoning),
        });
      }
      if (outcome.text)
        appendMessage(sessionId, {
          parent_id: stepParentId,
          role: "assistant",
          content: outcome.text,
          tokens: estTok(outcome.text),
        });
      persistParkedSteers(stepParentId); // steer parked during this in-flight call
      yield await endTurn("aborted", step);
      return;
    }

    if (outcome.finish.startsWith("error")) outcome.calls = []; // never execute calls from a broken stream

    // `afterLLMCall`: observe-only. Echoed markers are stripped and a broken
    // stream's calls dropped, so this is exactly what the loop persists and runs
    // this step — a plugin sees the settled response, not a draft of it.
    for (const p of hooked) {
      if (!p.hooks?.afterLLMCall) continue;
      await runHook(
        p,
        "afterLLMCall",
        () =>
          p.hooks!.afterLLMCall!({
            sessionId,
            step,
            model: cfg.model,
            text: outcome.text,
            calls: outcome.calls,
            usage: outcome.usage,
            finish: outcome.finish,
            reasoning: outcome.reasoning,
          }),
        hookWarn,
      );
    }

    let thinkSeq = 0;
    if (outcome.reasoning.trim()) {
      // Stage 3: capture the think node's seq — the assistant event carries it
      // so a live UI can anchor the think block to the store (not a minted item)
      thinkSeq = appendMessage(sessionId, {
        parent_id: stepParentId,
        role: "think",
        content: outcome.reasoning,
        tokens: estTok(outcome.reasoning),
      }).seq;
    }

    // `beforeTool` resolves BEFORE the assistant node is persisted, so a guard
    // plugin's arg rewrite (or veto) lands in the stored tool_calls JSON —
    // what ran, what the transcript stores, and what `tool_end` reports are
    // one text. Persisting first and patching the local afterwards left the DB
    // holding the pre-rewrite args next to the post-rewrite result.
    const prepared: { call: ToolCall; veto?: ToolResult }[] = [];
    const preWarns: string[] = [];
    for (const call of outcome.calls) {
      let c = call;
      let veto: ToolResult | undefined;
      // The ctx-only rail is enforced HERE, not just advertised in the prompt and
      // the tool list. A model that ignores its instructions (or answers from a
      // cached step whose tool list predated the threshold) would otherwise call
      // whatever it liked at exactly the moment the window cannot take it. The
      // veto keeps tool_call/tool_result pairing intact, so the transcript stays
      // well-formed and the model reads a plain reason instead of a dead call.
      if (ctxOnly && c.name !== "ctx") {
        veto = {
          ok: false,
          output:
            `error: context window is ${Math.round(budget.ratio * 100)}% full (limit ${Math.round(thresholds.ctxOnlyAt * 100)}%) — ` +
            `every tool except ctx is disabled. Compact your view now: hide used tool output and replace large results ` +
            `with their conclusions via ctx, then continue.`,
        };
      }
      for (const p of hooked) {
        if (!p.hooks?.beforeTool) continue;
        const patch = await runHook(
          p,
          "beforeTool",
          () =>
            p.hooks!.beforeTool!({
              sessionId,
              name: c.name,
              args: safeParseArgs(c.arguments).args,
            }),
          (message) => preWarns.push(message),
        );
        if (patch?.args !== undefined)
          c = { ...c, arguments: JSON.stringify(patch.args) };
        // a veto answers for the tool outright — the skipped run still lands
        // in the transcript so tool_call/tool_result pairing holds
        if (typeof patch?.output === "string")
          veto = { ok: true, output: patch.output };
      }
      prepared.push({ call: c, veto });
    }
    for (const w of preWarns) yield { type: "warn", message: w };

    const asstNode = appendMessage(sessionId, {
      parent_id: stepParentId,
      role: "assistant",
      content: outcome.text,
      tool_calls: prepared.length
        ? JSON.stringify(prepared.map((p) => p.call))
        : null,
      tokens:
        estTok(outcome.text) +
        prepared.reduce((a, p) => a + estTok(p.call.arguments), 0),
    });
    if (!quiet) yield { type: "assistant", seq: asstNode.seq, thinkSeq };
    if (outcome.usage)
      recordUsage(
        sessionId,
        asstNode.id,
        outcome.usage.prompt_tokens,
        outcome.usage.completion_tokens,
        outcome.usage.cached_tokens,
      );
    if (outcome.usage && !quiet) yield { type: "usage", ...outcome.usage };

    if (!prepared.length) {
      // Input parked during this call (ctrl+s, a background task finishing)
      // deserves an ANSWER, not just a save. `continue` re-enters the loop: the
      // top-of-loop drain consumes it (steered text becomes a user node, a wake
      // moves the chain parent to the landed result) and the next call answers
      // it. This is the "steer at end of turn" fix — keep taking steps while
      // something is waiting, instead of peeking once and stranding input that
      // arrives after the final reply resolved. The cap still bounds it: an
      // over-cap turn ends without consuming it.
      if (
        owner.hasPending(sessionId) &&
        (maxSteps <= 0 || step + 1 <= maxSteps)
      )
        continue;
      // Input can arrive in the window between the peek above and the turn's
      // return. Re-peek rather than persist-and-continue: `persistParkedSteers`
      // DRAINS the queue, so a `continue` after it finds nothing at the top of
      // the loop — the input was persisted as an orphan user node (or a wake
      // was requeued) and answered only by a later turn (the "my steer was
      // ignored" bug). Re-peeking lets `continue` reach the top-of-loop drain,
      // which injects it as a real step-boundary user message AND emits
      // `steered`, so the next call answers it in this turn.
      if (
        owner.hasPending(sessionId) &&
        (maxSteps <= 0 || step + 1 <= maxSteps)
      )
        continue;
      // A background job can finish on the macrotask right AFTER the reply
      // resolved — its completion steer or wake queues a tick later than the
      // synchronous peeks above, so they miss it and the turn ends with the
      // notification stranded (the "steering isn't sent" report). Yield one
      // macrotask before giving up so a just-finished job's input lands, then
      // re-check once.
      await new Promise((r) => setTimeout(r, 0));
      if (
        owner.hasPending(sessionId) &&
        (maxSteps <= 0 || step + 1 <= maxSteps)
      )
        continue;
      // Actually ending (nothing waiting, or the cap refuses the extra step):
      // persist whatever steered text is parked so it survives to be answered
      // next turn, and requeue any wakes so the pump below starts one.
      persistParkedSteers(asstNode.id);
      yield await endTurn(
        outcome.finish.startsWith("error")
          ? outcome.finish
          : outcome.finish || "stop",
        step,
      );
      return;
    }

    // ---- execute all calls in parallel; failures isolated per call ----
    // announce every call before awaiting any of them, so consumers can show
    // work as in-flight rather than only after the whole batch settles
    for (const { call } of prepared) {
      yield {
        type: "tool_start",
        id: call.id,
        name: call.name,
        args: eventArgs(call.arguments),
      };
    }

    const liveEvents = new EventQueue();

    const settled = Promise.all(
      prepared.map(async ({ call, veto }) => {
        /**
         * The kill switch for THIS call: the turn's abort is forwarded into it,
         * so esc takes the running tool down with the turn.
         */
        const ac = new AbortController();
        const onTurnAbort = () => ac.abort();
        signal?.addEventListener("abort", onTurnAbort, { once: true });
        if (signal?.aborted) ac.abort();
        const runOne = async (): Promise<{
          call: typeof call;
          node: MessageRow | null;
          res: ToolResult;
        }> => {
          let res: ToolResult | undefined = veto;
          res ??= await execToolCall(call, tools, {
            sessionId,
            cwd: session.cwd,
            signal: ac.signal,
            providerCfg: cfg,
            agents,
            tools,
            lsp: effCfg.lsp,
            diagnostics: effCfg.diagnostics,
            emit: quiet ? undefined : liveEvents.push,
            callId: call.id,
            ui: opts.ui,
            toolOutputCap: effCfg.toolOutputCap,
            readCap: effCfg.readCap,
            searchLimit: effCfg.searchLimit,
            searchHidden: effCfg.searchHidden,
            // Steer/background lifecycle: the loop owns the session's turn state,
            // so only it can populate these. Tools (repl) call them to notify the
            // agent when a detached job finishes; bare ToolContexts get undefined.
            steer: (text) => owner.steer(sessionId, text),
            backgroundStarted: () => owner.backgroundStarted(sessionId),
            backgroundEnded: () => owner.backgroundEnded(sessionId),
            // Session-scoped state for this tool, namespaced by the tool's own
            // name so a plugin cannot read or clobber the harness's keys
            // (`todos`, `children`, `live`) or another plugin's. Tool names are
            // unique in the registry, which is what makes the namespace free.
            kv: {
              get: <T>(key: string) =>
                kvGet<T>(sessionId, `${call.name}:${key}`),
              set: (key, value) =>
                kvSet(sessionId, `${call.name}:${key}`, value),
              delete: (key) => kvDelete(sessionId, `${call.name}:${key}`),
            },
            get pty() {
              return ptyStates.get(sessionId);
            },
            set pty(v: PtyState | undefined) {
              if (v === undefined) ptyStates.delete(sessionId);
              else ptyStates.set(sessionId, v);
            },
          } satisfies ToolContext);

          // `afterTool` runs HERE — after the tool, before appendMessage. That
          // ordering is the point: the patched output becomes the only version in
          // the system, so what the transcript stores, what the model reads on the
          // next step, and what `tool_end` reports are all the same text. Patching
          // after the append would leave the DB holding the unpatched output and
          // the model seeing it on every subsequent step.
          for (const p of hooked) {
            if (!p.hooks?.afterTool) continue;
            const patch = await runHook(
              p,
              "afterTool",
              () =>
                p.hooks!.afterTool!({
                  sessionId,
                  name: call.name,
                  args: safeParseArgs(call.arguments).args,
                  ok: res.ok,
                  output: res.output,
                }),
              // a warning from inside this closure cannot be yielded, so it takes
              // the same route a tool's own progress does
              (message) => liveEvents.push({ type: "warn", message }),
            );
            if (typeof patch?.output === "string") res.output = patch.output;
          }

          const node = appendMessage(sessionId, {
            parent_id: asstNode.id,
            role: "tool",
            content: res.output,
            tool_call_id: call.id,
            // the row stores REFS, not base64: the bytes were moved into
            // media_blobs by externalizeMedia (evaluated before this append), so
            // the row — and every cache built from it — stays a few dozen bytes
            // no matter how large the attachment is
            media: res.media?.length
              ? JSON.stringify(externalizeMedia(sessionId, res.media))
              : undefined,
            // media is billed at a flat estimate: chars/4 of base64 would report
            // ~3/4 of the raw file size as "tokens", drowning the real figure
            tokens: estTok(res.output) + (res.media?.length ?? 0) * 1500,
            // 200 chars is enough for every UI that shows a failed call, and the
            // cut is surrogate-safe: a lone half is stored as U+FFFD and never
            // comes back. An empty output stays "" — a failure must not read as
            // a success just because the command printed nothing.
            error: res.ok ? null : cutHead(res.output, 200),
          });

          // Presentation truncation, as a VIEW op rather than a rewrite: the row
          // above keeps `res.output` whole, and this op makes the model (and the
          // transcript) read a head+tail excerpt of it. The original is never
          // lost — `ctx restore` re-exposes it, and so does /undo.
          //
          // An op, not a smaller stored string, for three reasons: storage stays
          // append-only and replay stays deterministic; the budget is config, so
          // changing it must not require rewriting history; and the model needs
          // to be able to UNDO it, which is exactly what the existing op log
          // already supports for the ctx tool.
          //
          // `version` records which policy produced the text, so a session
          // truncated by an older policy is identifiable (and re-derivable).
          // `uncapped` (exec full, read with an explicit in-range limit) means the
          // caller sized this result on purpose: presenting it truncated would
          // silently undo the exact thing the caller asked for.
          const trunc = res.uncapped
            ? null
            : truncateToolResult(call.name, res.output, presentationCap);
          if (trunc) {
            appendOps(sessionId, [
              {
                kind: "replace",
                id: node.seq,
                content: trunc.text,
                version: trunc.version,
              },
            ]);
            // the model reads the view, not the row, so the truncated text is
            // what must ALSO ride tool_end — otherwise the live UI shows the
            // full body while the next step sees the excerpt
            res.output = trunc.text;
          }
          // Announce THIS call's completion now, not when the whole batch settles.
          //
          // The results are gathered by `Promise.all`, so a batch of three calls
          // used to emit all three `tool_end`s only after the SLOWEST finished: a
          // fast `read` next to a 30 s `bun test` stayed invisible for 30 s, and
          // the transcript showed nothing for a call that had already completed.
          // Pushing through the same live-event queue the tools' own progress uses
          // means the UI sees each result the moment it lands, in settle order.
          //
          // It goes AFTER the truncation above on purpose: `tool_end` must carry
          // the same text the next step reads.
          liveEvents.push({
            type: "tool_end",
            id: call.id,
            seq: node.seq,
            name: call.name,
            args: eventArgs(call.arguments),
            output: res.output,
            ok: res.ok,
          });
          return { call, node, res };
        };

        return runOne();
      }),
    );

    // Interleave whatever the tools emit with waiting for them, rather than
    // awaiting `settled` and flushing at the end — the latter would show a
    // delegated agent's whole run in one burst after it had finished.
    const finished = settled.finally(() => liveEvents.close());

    // An interrupt must not wait on the tools. exec, fetch and task honor
    // ctx.signal, but a tool that does not — an LSP server call with a cold
    // start, a question wizard waiting on the user, any plugin code — leaves the
    // turn pinned to its full runtime. ESC then looked broken: the tool kept
    // running, nothing was appended, and the UI sat on an in-flight call the
    // user had already told it to stop. So the abort is RACED here: it ends the
    // turn, and the orphaned tool keeps running detached (its own cleanup still
    // fires) but can no longer hold the loop.
    if (signal) {
      // raced by VALUE, not by mutating a flag: assigning inside a .then()
      // defeats control-flow analysis, so a `winner` variable would be typed
      // as the literal "tools" at the read and the comparison would not compile
      const aborted = whenAborted(signal);
      try {
        const outcome = await Promise.race([
          finished.then(() => "tools" as const),
          aborted.promise.then(() => "abort" as const),
        ]);
        if (outcome === "abort") {
          liveEvents.close();
          persistParkedSteers(asstNode.id);
          yield await endTurn("aborted", step);
          return;
        }
      } finally {
        aborted.dispose();
      }
    }

    while (!liveEvents.done) {
      await liveEvents.ready();
      for (const ev of liveEvents.drain()) yield ev;
    }
    const results = await finished;

    // A detached call settles as `null` — its own row and `tool_end` still land
    // when the work finishes, but this step must not wait for it, so it is not a
    // parent candidate and not a result the model sees this turn.
    const landed = results.filter(
      (r): r is NonNullable<typeof r> => r !== null,
    );

    // No second `tool_end` pass here: each call emitted its own through
    // `liveEvents` the moment it settled (see the closure above). Emitting again
    // would double every result, and emitting them HERE instead would re-impose
    // the original bug — everything appearing only once the slowest call ended.

    // next step's assistant hangs off the last tool result of this step
    stepParentId = landed[landed.length - 1]?.node?.id ?? asstNode.id;

    if (signal?.aborted) {
      // A steer parked while the tool ran (ctrl+s mid-tool, a background job
      // finishing) is dropped by this abort exit unless it is persisted here —
      // the top-of-loop drain never runs because the turn returns immediately.
      persistParkedSteers(stepParentId);
      yield await endTurn("aborted", step);
      return;
    }
  }
}
