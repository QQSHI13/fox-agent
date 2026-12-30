// Library entry: embed fox-agent in other tools or scripts.
//   import { createAgent } from "fox-agent/sdk";
import {
  createSession,
  getSession,
  listSessions,
  forkSession,
  pinSession,
  unpinSession,
  applyViewOps,
  undoOp,
  redoOp,
} from "./store/db.ts";
import { projectView, visibleNodes } from "./context/view.ts";
import { loadConfig, resolveProfile, type Config } from "./core/config.ts";
import { isTrusted, shouldSkipTrustCheck } from "./core/trust.ts";
import { errMsg } from "./core/errors.ts";
import type { AgentEvent } from "./core/events.ts";
import type { ProviderConfig } from "./providers/types.ts";
import { resolveChat, routeConfig } from "./providers/index.ts";
import { setActiveEndpoint } from "./providers/models.ts";
import { runTurnCore, type TurnOptions } from "./loop/turn.ts";
import { steer, turnRunning } from "./loop/steer.ts";
import { shutdownTools } from "./tools/index.ts";

// The plugin surface. Re-exported here rather than only from src/plugins/ so a
// plugin author writes one import — `import type { FoxPlugin } from "fox-agent/sdk"`
// — and gets the tool and provider types a plugin needs along with it.
export type {
  FoxPlugin,
  PluginHooks,
  PluginCommand,
  PluginCommandContext,
  SessionStartContext,
  BeforeInputContext,
  BeforeInputPatch,
  BeforeContextContext,
  BeforeContextPatch,
  BeforeLLMCallContext,
  BeforeLLMCallPatch,
  AfterLLMCallContext,
  AfterToolContext,
  AfterToolPatch,
  BeforeToolContext,
  BeforeToolPatch,
  TurnStartContext,
  TurnEndContext,
  SessionEndContext,
  KeyChord,
  KeyBinding,
  KeyBindingContext,
  TuiRegion,
  TuiRegionPlane,
  TuiWrapOptions,
  GatewayMethodContext,
  GatewayContribution,
} from "./plugins/types.ts";
export type {
  Config,
  McpServerConfig,
  ExternalAgentConfig,
} from "./core/config.ts";
export type { TurnOptions } from "./loop/turn.ts";
export type { SessionRow } from "./store/db.ts";
export type { ViewNode } from "./context/view.ts";
export { definePlugin } from "./plugins/manifest.ts";
export type {
  PluginContributions,
  PluginManifest,
  PluginPermission,
} from "./plugins/manifest.ts";
export type { Tool, ToolContext, ToolResult } from "./core/tool.ts";
export { ok, fail } from "./core/tool.ts";
export type { UiBridge, UiStep } from "./core/ui.ts";
export type {
  ChatFn,
  ChatMessage,
  ProviderConfig,
  StreamEvent,
  ToolDef,
} from "./providers/types.ts";
/**
 * The context-surgery primitives, exported so a plugin writes the same ops the
 * `ctx` tool does. `beforeContext` hands these back to change what the model
 * sees; because they are appended rather than applied destructively, the
 * harness's undo, replay and `/prune` all keep working on a plugin's edit.
 */
export type { ViewOp, DeleteOp, ReplaceOp, RestoreOp } from "./store/db.ts";

/**
 * Session lifecycle. Safe, typed operations over the session store — plugins
 * get these rather than a raw SQL handle, so the append-only log + view-op
 * invariants hold no matter who calls them. `forkSession` clones a session up
 * to an optional message seq and returns the new session row.
 */
export { createSession, getSession, listSessions, forkSession };

/**
 * View projection and reversible context surgery. `projectView` returns the
 * raw rows plus the view's ops (cached by watermark, so it self-invalidates);
 * `visibleNodes` filters out hidden/orphaned nodes. `applyViewOps`, `undoOp`
 * and `redoOp` append ops rather than mutating stored rows.
 */
export { projectView, visibleNodes, applyViewOps, undoOp, redoOp };

/**
 * Delivery and busy state across sessions. Turn locks and the turn registry are
 * per-session, so a plugin can run a turn on a fork while the user keeps
 * working in the original session. `steer` queues text for a session's agent
 * (delivered at the next step boundary, or starting a turn if idle).
 */
export { steer, turnRunning };

/** Provider dispatch and request-identity routing for plugin-made LLM calls. */
export { resolveChat, routeConfig };

/**
 * State a plugin region can depend on.
 *
 * This is the ONLY reactive primitive a plugin gets. `signal` creates readable,
 * writable state; reading it inside `regions.*.paint` subscribes the region to
 * it, and writing it repaints that region on the next frame.
 *
 * `effect` is deliberately not exported. A plugin-owned effect would run on its
 * own schedule, outside the TUI's single flush, and could repaint the terminal
 * mid-composite — which is exactly the invariant the pull model exists to hold.
 * A region's `paint` IS its effect: the host owns when it runs.
 */
export { signal as regionSignal } from "./tui/reactive.ts";
export type { Signal as RegionSignal } from "./tui/reactive.ts";
/**
 * Ask the host to re-derive a region (or everything, when omitted).
 *
 * A region's `paint` re-runs on its own reads, so a plugin that only changes its
 * own band needs nothing more. This is for the other case: a plugin that changed
 * something ANOTHER region renders — the transcript's viewport height, say — has
 * no way to subscribe to it, because that state is the host's. The host owns the
 * re-derive; the plugin just asks.
 *
 * Returns false when no TUI is attached (a headless run), which is not an error.
 */
export { requestRepaint as repaint } from "./plugins/load.ts";
export type { RepaintRegion } from "./plugins/load.ts";

export interface AgentRunResult {
  text: string;
  reason: string;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    cached_tokens?: number;
  } | null;
}

export interface RunTurnOptions {
  /**
   * Routed provider for this turn. When omitted, the session's own model and the
   * active config profile are used. A plugin command's `ctx.provider` is already
   * routed, so passing it through keeps the same headers and cache affinity.
   */
  provider?: ProviderConfig;
  /** config for tools, MCP and plugin hooks; defaults to loadConfig({ cwd: session.cwd }) */
  config?: Config;
  signal?: AbortSignal;
  /** called for every event the turn emits */
  onEvent?: (ev: AgentEvent) => void;
  /** overrides for step caps, retries, quiet mode, or injected chat/registry */
  turn?: TurnOptions;
}

async function consumeTurn(
  events: AsyncGenerator<AgentEvent>,
  onEvent?: (ev: AgentEvent) => void,
): Promise<AgentRunResult> {
  let text = "";
  let reason = "";
  let usage: AgentRunResult["usage"] = null;
  for await (const ev of events) {
    onEvent?.(ev);
    if (ev.type === "text") text += ev.delta;
    else if (ev.type === "usage")
      usage = {
        prompt_tokens: ev.prompt_tokens,
        completion_tokens: ev.completion_tokens,
        cached_tokens: ev.cached_tokens ?? 0,
      };
    else if (ev.type === "done") reason = ev.reason;
  }
  return { text: text.trim(), reason, usage };
}

/**
 * Run one prompt to completion on an EXISTING session — the primitive behind
 * fork-and-run plugins, schedulers and batch tools. Turn locks and the turn
 * registry are per-session, so this can run concurrently with the user's own
 * turn in another session. The session DB handle is pinned for the turn's
 * lifetime so a concurrent open of another session cannot evict it mid-append.
 */
export async function runTurnOn(
  sessionId: string,
  prompt: string,
  opts: RunTurnOptions = {},
): Promise<AgentRunResult> {
  const session = getSession(sessionId);
  if (!session) throw new Error(`no such session: ${sessionId}`);
  // The SDK never prompts, so an untrusted directory runs restricted (the
  // same rule headless and ACP runs follow). Without this `loadConfig`'s
  // default treated every SDK caller as trusted and spawned project MCP
  // servers, LSP servers and skills from a cloned repo.
  const trusted = shouldSkipTrustCheck() || isTrusted(session.cwd);
  const config = opts.config ?? loadConfig({ cwd: session.cwd, trusted });
  let provider = opts.provider;
  if (!provider) {
    const resolved = resolveProfile(config);
    setActiveEndpoint(resolved.baseUrl);
    provider = {
      baseUrl: resolved.baseUrl,
      apiKey: resolved.apiKey,
      model: session.model || config.model,
      provider: resolved.format,
      label: resolved.label,
      headers: resolved.headers,
      sampling: resolved.sampling,
    };
  }
  const turn = opts.turn ?? {};
  pinSession(sessionId);
  try {
    return await consumeTurn(
      runTurnCore(sessionId, provider, prompt, opts.signal, {
        maxSteps: turn.maxSteps ?? config.maxSteps,
        source: "sdk",
        lockKind: turn.lockKind,
        retryLimit: turn.retryLimit ?? config.retryLimit,
        compactWarnAt: turn.compactWarnAt ?? config.compactWarnAt,
        compactCtxOnlyAt: turn.compactCtxOnlyAt ?? config.compactCtxOnlyAt,
        quiet: turn.quiet,
        projectInstructions:
          turn.projectInstructions ?? config.projectInstructions,
        config,
        chat: turn.chat ?? resolveChat,
        registryOverride: turn.registryOverride,
        pluginsOverride: turn.pluginsOverride,
      }),
      opts.onEvent,
    );
  } finally {
    unpinSession(sessionId);
  }
}

export interface FoxAgent {
  sessionId: string;
  cwd: string;
  config: Config;
  provider: ProviderConfig;
  /** Run one prompt to completion. Events stream via onEvent. */
  run(
    prompt: string,
    opts?: {
      signal?: AbortSignal;
      onEvent?: (ev: AgentEvent) => void;
      turn?: TurnOptions;
    },
  ): Promise<AgentRunResult>;
  close(): Promise<void>;
}

export async function createAgent(
  opts: {
    cwd?: string;
    model?: string;
    baseUrl?: string;
    apiKey?: string;
    provider?: ProviderConfig["provider"];
    maxSteps?: number;
  } = {},
): Promise<FoxAgent> {
  const cwd = opts.cwd ?? process.cwd();
  const trusted = shouldSkipTrustCheck() || isTrusted(cwd);
  const config = loadConfig({ cwd, ...opts, trusted });
  if (!config.apiKey)
    throw new Error(
      "fox-agent: no API key (set FOX_AGENT_API_KEY / OPENAI_API_KEY / ANTHROPIC_API_KEY)",
    );

  const resolved = resolveProfile(config);
  setActiveEndpoint(resolved.baseUrl);
  const provider: ProviderConfig = {
    baseUrl: resolved.baseUrl,
    apiKey: resolved.apiKey,
    model: config.model,
    provider: resolved.format,
    label: resolved.label,
    headers: resolved.headers,
    sampling: resolved.sampling,
  };
  const sessionId = createSession(
    cwd,
    config.model,
    resolved.label ?? config.provider ?? null,
  ).id;
  getSession(sessionId);

  return {
    sessionId,
    cwd,
    config,
    provider,
    run(prompt, runOpts = {}) {
      return runTurnOn(sessionId, prompt, {
        provider,
        config,
        signal: runOpts.signal,
        onEvent: runOpts.onEvent,
        turn: runOpts.turn,
      });
    },
    async close() {
      try {
        await shutdownTools(sessionId);
      } catch (e) {
        console.error(`fox-agent: cleanup: ${errMsg(e)}`);
      }
    },
  };
}
