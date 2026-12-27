/**
 * The host API an ON-DISK plugin talks to.
 *
 * A plugin is a separate program on disk: it cannot `import` fox-agent's
 * internals (a compiled binary has no `src/` beside it), so the host publishes
 * the capabilities a plugin may use on `globalThis.foxHost` before any plugin
 * runs. A plugin reads what it needs from there — the session store, the turn
 * engine, the provider config — and stays independent of the harness's file
 * layout.
 *
 * This is the plugin/host boundary in one place: everything a plugin can reach
 * is listed in `FoxHostApi` below.
 */
import {
  listSessions,
  getSession,
  allMessagesLite,
  createSession,
  sessionUsage,
  lastPromptTokens,
} from "../store/db.ts";
import { runTurnRouted } from "../owner/route.ts";
import { onOwnerConfigChange } from "../owner/client.ts";
import { resolveChat } from "../providers/index.ts";
import { VERSION } from "../core/version.ts";
import {
  applySessionModel,
  COMMANDS,
  runSlashCommand,
  type HarnessState,
} from "../commands.ts";
import { loadProjectInstructions } from "../core/discovery.ts";
import { activePlugins } from "../plugins/load.ts";
import type { FoxPlugin } from "../plugins/types.ts";
import type { Config } from "../core/config.ts";
import type { ProviderConfig } from "../providers/types.ts";
import type { AgentEvent } from "../core/events.ts";
import { modelBudget } from "../context/budget.ts";

export interface FoxHostApi {
  version: string;
  /** the host's config and provider (what the plugin would otherwise build) */
  config: Config;
  provider: ProviderConfig;
  /** the session store */
  sessions: {
    list(limit?: number): {
      id: string;
      title: string | null;
      cwd: string;
      model: string;
      updated_at: number;
    }[];
    get(id: string): {
      id: string;
      title: string | null;
      cwd: string;
      model: string;
      updated_at: number;
    } | null;
    /**
     * The transcript, with the tool metadata a replaying front end needs.
     *
     * `tool_calls` (JSON `[{id, name, arguments}]`) sits on the assistant row
     * that requested the calls; a `tool` row carries the output in `content`
     * and the call it answers in `tool_call_id`. Handing both through is what
     * lets a replayed tool card show its name and arguments instead of a bare
     * "tool" — the gateway had only output before, because this projection
     * dropped them.
     *
     * Still a projection, not `SELECT *`: `media` (base64 blobs) and `tokens`
     * stay out, since no front end displays them on replay.
     */
    messages(id: string): {
      role: string;
      content: string;
      seq: number;
      tool_calls?: string | null;
      tool_call_id?: string | null;
    }[];
    create(cwd?: string): { id: string };
    /**
     * Token accounting for one session, for a status bar that tells the truth.
     *
     * `prompt`/`completion`/`cached` are running totals for the session, so a
     * cache-hit ratio has real numerators; `last` is the size of the most
     * recent request's prompt (the live window, which drops after a
     * compaction) and `window` is the model's capacity, so a "context used"
     * figure is a ratio rather than a guess. `trigger` is where compaction
     * fires, computed by the same function the engine uses.
     */
    usage(id: string): {
      prompt: number;
      completion: number;
      cached: number;
      last: number;
      window: number;
      trigger: number;
    };
  };
  /** run one turn, yielding the same events the TUI renders */
  turn(
    sessionId: string,
    prompt: string,
    signal?: AbortSignal,
  ): AsyncGenerator<AgentEvent>;
  /**
   * The slash-command surface — the SAME commands the TUI offers (/model,
   * /sessions, /delete, /prune, /undo, /ops, /todo, /usage, /view, …). A plugin
   * (the gateway) gets the whole surface for free instead of reimplementing it.
   */
  commands: {
    /** the command list, for hints and autocomplete */
    list(): {
      name: string;
      desc: string;
      usage?: string;
      arg?: boolean;
      mutates?: boolean;
    }[];
    /** run one against a session; returns what the TUI would show */
    run(
      sessionId: string,
      input: string,
    ): Promise<{ output?: string; newSessionId?: string; handled: boolean }>;
  };
  /** the chat function the host would use (so a plugin can talk to the model) */
  chat: typeof resolveChat;
  /**
   * The loaded plugins themselves, bundled ones included.
   *
   * A front-end plugin (the gateway) serves other plugins' contributions —
   * `gateway.methods`, `gateway.routes`, `gateway.panels` — so it needs the
   * live list, not a copy taken before loading finished. Read on every call:
   * `/reload` swaps the array, and a server that cached it would keep serving
   * the plugins it booted with.
   */
  plugins: {
    active(): FoxPlugin[];
  };
}

declare global {
  var foxHost: FoxHostApi | undefined;
}

/**
 * The config/provider the published api reads from.
 *
 * Held in a module-level slot rather than captured by value: the API is
 * installed once at boot, but `/reload` swaps the config and provider. Every
 * read (the `config`/`provider` properties and every closure below) goes
 * through this slot, so a plugin holding `foxHost` sees the reloaded values.
 */
let live: { config: Config; provider: ProviderConfig } | undefined;

// One subscription per process: the owner daemon owns global config and
// broadcasts every change (`config.set`, `/reload` in another window, or an
// external file edit). Updating `live` here keeps this process's published
// host API on the daemon's config without restarting the plugin.
let ownerConfigSubscribed = false;
function subscribeOwnerConfig(): void {
  if (ownerConfigSubscribed) return;
  ownerConfigSubscribed = true;
  onOwnerConfigChange((msg) => {
    const config = msg.config as Config | undefined;
    const provider = msg.provider as ProviderConfig | undefined;
    if (config && provider) live = { config, provider };
  });
}

/**
 * The provider and turn config for ONE session: global config + this session's
 * stored model/provider override (the same `applySessionModel` the TUI runs
 * when switching sessions) + project instructions from THIS session's cwd,
 * never the gateway process's cwd. Read fresh per turn so a `/model` or daemon
 * config change applies to the very next turn.
 */
function sessionTurn(sessionId: string): {
  provider: ProviderConfig;
  config: Config;
} {
  const { config, provider: baseProvider } = live!;
  const row = getSession(sessionId);
  const state: HarnessState = {
    sessionId,
    cwd: row?.cwd ?? process.cwd(),
    provider: { ...baseProvider },
    config,
    interactive: false,
  };
  if (row) applySessionModel(row, state);
  return {
    provider: state.provider,
    config: {
      ...config,
      projectInstructions: loadProjectInstructions(state.cwd),
    },
  };
}


/**
 * Swap the live config/provider the published host API reads from. Called by
 * the app after `/reload` has applied a new config, when the API is installed.
 */
export function updateHostApiConfig(
  config: Config,
  provider: ProviderConfig,
): void {
  live = { config, provider };
}

/**
 * Publish the host API. Called once by the CLI before any plugin can run, so
 * an on-disk plugin has the same access a bundled one gets.
 */
export function installHostApi(
  config: Config,
  provider: ProviderConfig,
): FoxHostApi {
  live = { config, provider };
  subscribeOwnerConfig();
  const api: FoxHostApi = {
    version: VERSION,
    get config() {
      return live!.config;
    },
    get provider() {
      return live!.provider;
    },
    sessions: {
      list: (limit = 100) =>
        listSessions(limit).map((s) => ({
          id: s.id,
          title: s.title,
          cwd: s.cwd,
          model: s.model,
          updated_at: s.updated_at,
        })),
      get: (id) => {
        const s = getSession(id);
        return s
          ? {
              id: s.id,
              title: s.title,
              cwd: s.cwd,
              model: s.model,
              updated_at: s.updated_at,
            }
          : null;
      },
      messages: (id) =>
        getSession(id)
          ? allMessagesLite(id).map((m) => ({
              role: m.role,
              content: m.content,
              seq: m.seq,
              tool_calls: m.tool_calls,
              tool_call_id: m.tool_call_id,
            }))
          : [],
      create: (cwd) => {
        const s = createSession(cwd ?? process.cwd(), live!.provider.model);
        return { id: s.id };
      },
      usage: (id) => {
        if (!getSession(id))
          return {
            prompt: 0,
            completion: 0,
            cached: 0,
            last: 0,
            window: 0,
            trigger: 0,
          };
        const { config, provider } = live!;
        const u = sessionUsage(id);
        return {
          ...u,
          last: lastPromptTokens(id),
          window: modelBudget(provider.model).contextWindow,
          trigger: Math.floor(
            modelBudget(provider.model).contextWindow * config.compactWarnAt,
          ),
        };
      },
    },
    turn: (sessionId, prompt, signal) => {
      // Route through the owner daemon like TUI/ACP/-p: one writer per session.
      // Omitting `chat` keeps the turn remote-capable (route.ts falls back to
      // in-process only when no chat override is injected or no daemon can run).
      const { config, provider } = sessionTurn(sessionId);
      return runTurnRouted(sessionId, provider, prompt, signal, {
        maxSteps: config.maxSteps,
        source: "gateway",
        retryLimit: config.retryLimit,
        compactWarnAt: config.compactWarnAt,
        compactCtxOnlyAt: config.compactCtxOnlyAt,
        projectInstructions: config.projectInstructions,
        config,
      });
    },
    commands: {
      list: () =>
        COMMANDS.map((c) => ({
          name: c.name,
          desc: c.desc,
          usage: c.usage,
          arg: c.arg,
          mutates: c.mutates,
        })),
      run: async (sessionId, input) => {
        // The TUI's OWN command runner, against a state scoped to this session.
        // A plugin (the gateway) therefore gets /model, /sessions, /delete,
        // /prune, /undo, /ops, /todo, /usage, /view … for free — the same code
        // the TUI runs, not a reimplementation that can drift.
        const s = getSession(sessionId);
        const { config, provider } = live!;
        const state: HarnessState = {
          sessionId,
          cwd: s?.cwd ?? process.cwd(),
          provider,
          config,
          configPath: undefined,
          // NOT interactive: a picker/prompt would block a headless host, so
          // those commands take their printed/argument form instead.
          interactive: false,
        };
        const res = runSlashCommand(input, state);
        if (!res) return { handled: false };
        // Run the async task seam (e.g. /mcp status, /plugin list) instead of
        // dropping it and returning `(no output)`.
        const taskOut = res.task ? await res.task() : undefined;
        const output = [res.output, taskOut].filter(Boolean).join("\n");
        return {
          handled: true,
          ...(output ? { output } : {}),
          newSessionId: res.newSessionId,
        };
      },
    },
    chat: resolveChat,
    plugins: { active: () => activePlugins() },
  };
  globalThis.foxHost = api;
  return api;
}
