/**
 * The web gateway's session engine — runs IN the owner daemon's process.
 *
 * Shares everything with the daemon's other windows:
 *  - turns are enqueued through `bridge.enqueueTurn` (the daemon's own turn
 *    queue and `runTurnCore` driver) — never a second loop;
 *  - abort/steer/peek/withdraw read and mutate `bridge.owner` (the one
 *    `TurnOwner` for this FOX_AGENT_HOME);
 *  - events arrive from `bridge.localSubs` (fed by the daemon's `publish`) and
 *    from this process's `publish`, so a turn started by a TUI, `-p` or ACP
 *    window streams into every open browser tab live;
 *  - global config comes from `bridge.config` (the daemon's watched config
 *    controller) and session model overrides come from the session row.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  allOps,
  applyViewOps,
  createSession,
  deleteSession,
  forkSession,
  getSession,
  kvDelete,
  kvGet,
  kvSet,
  lastPromptTokens,
  lastUsedModel,
  listSessions,
  listSessionFolders,
  opsCount,
  redoOp,
  sessionUsage,
  setRefTitle,
  setSessionMode,
  undoOp,
  type ViewOp,
} from "../store/db.ts";
import { chatModeOf, excludeToolsFor, type ChatMode } from "../core/modes.ts";
import { projectView } from "../context/view.ts";
import { viewTokenEstimate } from "../context/render.ts";
import {
  formatPruneReport,
  pruneSession,
  PRUNE_MODES,
  type PruneMode,
} from "../store/prune.ts";
import { getTodos, type TodoItem } from "../plugins/bundled/todo.ts";
import { estimateViewTokens, modelBudget } from "../context/budget.ts";
import { MAX_ATTACH_BYTES } from "../core/media.ts";
import { expandMentions } from "../core/mentions.ts";
import { childEnv } from "../core/childenv.ts";
import { shellArgv } from "../core/shell.ts";
import { endpointModels, ensureEndpointModels } from "../providers/endpointmodels.ts";
import { providerPresets } from "../providers/modelsdev.ts";
import type { MediaPart } from "../providers/types.ts";
import type { Config } from "../core/config.ts";
import { effectiveConfigPath, loadConfig, resolveChatCwd, resolveProfile } from "../core/config.ts";
import { isTrusted } from "../core/trust.ts";
import { isReasoningEffort, REASONING_EFFORTS } from "../core/reasoning.ts";
import {
  allCommandSpecs,
  applySessionModel,
  COMMANDS,
  findCommand,
  matchCommands,
  runSlashCommand,
  type CommandResult,
  type HarnessState,
  type PromptRequest,
} from "../commands.ts";
import { THEME_PRESETS, themeName } from "../tui/themes.ts";
import type { Theme } from "../tui/themes.ts";
import type { UiBridge, UiStep } from "../core/ui.ts";
import { bundledDisabled } from "../plugins/bundled.ts";
import { rateFor } from "../plugins/bundled/cost.ts";
import { detachForTree, killTree } from "../tools/exec.ts";
import type { GatewayBridge } from "./types.ts";
import { PromptSession, type PromptView } from "./wizard.ts";
import { transcriptPage, transcriptStamp, type TranscriptPage } from "./transcript.ts";
import { parseSettingsPatch, settingsSnapshot, type SettingsSnapshot } from "./settings.ts";

/** Cap a `!cmd`'s piped stdout/stderr so one runaway command cannot flood every
 *  connected browser with a single giant frame (keeps the head, truncates). */
const SHELL_OUTPUT_CAP = 200_000;
async function readCapped(stream: ReadableStream<Uint8Array> | null): Promise<string> {
  if (!stream) return "";
  const reader = stream.getReader();
  const dec = new TextDecoder();
  let out = "";
  let truncated = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (truncated) continue; // drain so the child never blocks on a full pipe
      out += dec.decode(value, { stream: true });
      if (out.length > SHELL_OUTPUT_CAP) {
        out = out.slice(0, SHELL_OUTPUT_CAP);
        truncated = true;
      }
    }
  } finally {
    reader.releaseLock();
  }
  out += dec.decode();
  return truncated ? out + "\n… (output truncated)" : out;
}

/** Commands that never touch a session — runnable with `sessionId: ""`. */
const STATELESS_COMMANDS = new Set(["/help", "/version", "/plugin", "/mcp", "/upgrade", "/reload"]);

export interface SessionSummary {
  id: string;
  title: string | null;
  cwd: string;
  model: string;
  provider: string | null;
  updatedAt: number;
  createdAt: number;
  tokens: number;
  preview: string | null;
  running: boolean;
  mode: ChatMode;
}

export interface UsageInfo {
  prompt: number;
  completion: number;
  cached: number;
  last: number;
  contextTokens: number;
  window: number;
  ratio: number;
  model: string;
  provider: string;
  baseUrl: string;
  reasoningEffort?: string;
  /** Session cost in USD from the bundled:cost plugin (tokens x catalog rates). */
  cost?: number;
}

export interface CommandReply {
  handled: boolean;
  output?: string;
  newSessionId?: string;
  prompt?: PromptView;
  picker?: "sessions" | "models" | "themes";
  theme?: string;
  exit?: boolean;
  storeChanged?: boolean;
  busy?: boolean;
  refused?: boolean;
}

export interface EngineHooks {
  /** Push a JSON frame to every WebSocket client subscribed to `sessionId` (or all when `sessionId` is undefined). */
  push(sessionId: string | undefined, msg: Record<string, unknown>): void;
  /** Push to the specific client owning a `UiBridge` question. */
  pushClient(clientId: number, msg: Record<string, unknown>): void;
  /** Optional override for tests — never used by the daemon server. */
  runInProcessTurn?: boolean;
}


export class GatewayEngine {
  private prompts = new Map<string, PromptSession>();
  /** Which WS client owns each prompt (absent: broadcast/bridge prompt). */
  private promptOwners = new Map<string, number>();
  /** Session each prompt belongs to, for cleanup on abort. */
  private promptSessions = new Map<string, string>();
  private promptByToolKey = new Map<string, { clientId: number; resolve: (v: unknown) => void }>();
  private attached = new Map<string, () => void>();
  private watchCount = new Map<string, number>();
  /** Session -> pids of in-flight `!cmd` shells, so abort() can kill them. */
  private shells = new Map<string, Set<number>>();

  constructor(
    readonly bridge: GatewayBridge,
    private hooks: EngineHooks,
  ) {}

  /** Subscribe this engine to a session's daemon broadcasts (ref-counted across clients). */
  watch(sessionId: string): void {
    const n = (this.watchCount.get(sessionId) ?? 0) + 1;
    this.watchCount.set(sessionId, n);
    if (n === 1) {
      const fn = (msg: Record<string, unknown>) => this.handleDaemonMsg(sessionId, msg);
      // localSubs is shared with other in-process listeners: add to the set, never replace it.
      let set = this.bridge.localSubs.get(sessionId);
      if (!set) {
        set = new Set();
        this.bridge.localSubs.set(sessionId, set);
      }
      set.add(fn);
      this.hostListeners.set(sessionId, fn);
    }
    this.ensureHost(sessionId);
  }

  unwatch(sessionId: string): void {
    // An unwatch for a session this engine never watched must not remove a
    // listener it does not own nor detach a host another path installed.
    if (!this.watchCount.has(sessionId)) return;
    const n = (this.watchCount.get(sessionId) ?? 1) - 1;
    if (n > 0) {
      this.watchCount.set(sessionId, n);
      return;
    }
    this.watchCount.delete(sessionId);
    const fn = this.hostListeners.get(sessionId);
    const set = this.bridge.localSubs.get(sessionId);
    if (fn && set) {
      set.delete(fn);
      if (set.size === 0) this.bridge.localSubs.delete(sessionId);
    }
    this.hostListeners.delete(sessionId);
    this.attached.get(sessionId)?.();
    this.attached.delete(sessionId);
  }

  /** Drop all watch/bookkeeping state (server stop / restart). */
  reset(): void {
    for (const sid of [...this.watchCount.keys()]) {
      const n = this.watchCount.get(sid) ?? 1;
      for (let i = 0; i < n; i++) this.unwatch(sid);
    }
    for (const id of [...this.prompts.keys()]) this.cancelPrompt(id);
    this.watchCount.clear();
  }

  // ---- session & model resolution ----------------------------------------

  private baseConfig(): Config {
    return this.bridge.config.current().config;
  }

  /** Provider + HarnessState for one session, reading its stored model override. */
  stateFor(sessionId: string): HarnessState {
    const base = this.baseConfig();
    const s = getSession(sessionId);
    const cwd = s?.cwd ?? process.cwd();
    // Project config: a repo's safe keys (model, maxSteps, caps…) apply to a
    // gateway turn exactly as they do to a TUI turn in the same directory.
    // Untrusted dirs only get the safe subset, same as the TUI.
    let cfg = {
      ...base,
      projectInstructions: this.bridge.config.configFor(cwd).projectInstructions,
    };
    try {
      cfg = loadConfig({
        cwd,
        trusted: isTrusted(cwd),
        ...(effectiveConfigPath() ? { configPath: effectiveConfigPath() } : {}),
      });
    } catch {
      // a broken/unreadable project file must not kill the session's config
    }
    const state: HarnessState = {
      sessionId,
      cwd,
      provider: { ...this.bridge.config.current().provider },
      config: cfg,
      configPath: effectiveConfigPath(),
      interactive: true,
    };
    if (s) applySessionModel(s, state);
    // A per-session reasoning effort (the web effort chip) overrides the global
    // one — `/thinking` is refused over the gateway (mutates), so this is the
    // only way a browser can set it without rewriting the owner's config.
    const effort = kvGet<string>(sessionId, "reasoningEffort");
    if (isReasoningEffort(effort)) {
      state.provider = {
        ...state.provider,
        sampling: { ...state.provider.sampling, reasoningEffort: effort },
      };
    }
    return state;
  }

  /** Set (or clear) this session's reasoning effort. Returns what is now set. */
  setEffort(sessionId: string, effort: string): { effort: string | undefined } {
    if (!getSession(sessionId)) throw new Error("no such session");
    const v = effort === "default" || effort === "" ? "" : effort;
    if (v && !isReasoningEffort(v))
      throw new Error(`unknown reasoning effort: ${effort} — use ${REASONING_EFFORTS.join("|")} or default`);
    if (v) kvSet(sessionId, "reasoningEffort", v);
    else kvDelete(sessionId, "reasoningEffort");
    return { effort: v || undefined };
  }

  private uiBridge(sessionId: string, clientId?: number): UiBridge {
    return {
      select: async (title, options, opts) => {
        const steps: UiStep[] = [
          {
            key: "v",
            label: title,
            kind: "select",
            options: options.map((o) => ({ value: o.value, label: o.label ?? o.value })),
            initial: opts?.initial,
          },
        ];
        const r = await this.askUi(sessionId, clientId, title, steps);
        return r?.v;
      },
      input: async (title, opts) => {
        const steps: UiStep[] = [
          {
            key: "v",
            label: title,
            kind: "text",
            initial: opts?.initial,
            hint: opts?.hint,
            secret: opts?.secret,
            allowEmpty: opts?.allowEmpty,
          },
        ];
        const r = await this.askUi(sessionId, clientId, title, steps);
        return r?.v;
      },
      wizard: (title, steps) => this.askUi(sessionId, clientId, title, steps),
    };
  }

  private askUi(
    sessionId: string,
    clientId: number | undefined,
    title: string,
    steps: UiStep[],
  ): Promise<Record<string, string> | undefined> {
    return new Promise((resolve) => {
      const id = `p${randomBytes(6).toString("hex")}`;
      const p = new PromptSession(id, sessionId, title, steps, (ans) => {
        this.prompts.delete(id);
        this.promptOwners.delete(id);
        this.promptSessions.delete(id);
        // A UiBridge prompt pushes its result to the caller as an event AND resolves.
        if (clientId !== undefined) {
          this.hooks.pushClient(clientId, {
            event: "ui.prompt_done",
            promptId: id,
            sessionId,
            answers: ans,
          });
        }
        resolve(ans ?? undefined);
      });
      this.prompts.set(id, p);
      this.promptSessions.set(id, sessionId);
      if (clientId !== undefined) this.promptOwners.set(id, clientId);
      const view = p.view();
      if (clientId !== undefined) {
        this.hooks.pushClient(clientId, {
          event: "ui.prompt",
          sessionId,
          prompt: view,
          bridge: true,
        });
      } else {
        this.hooks.push(sessionId, { event: "ui.prompt", sessionId, prompt: view, bridge: true });
      }
    });
  }

  private hostListeners = new Map<string, (msg: Record<string, unknown>) => void>();

  private ensureHost(sessionId: string): void {
    const s = getSession(sessionId);
    if (!s || this.attached.has(sessionId)) return;
    // Never take over a session's host when a TUI/ACP window already owns it —
    // replacing it would redirect that window's steered turns and background
    // wakes into the browser's (possibly unwatched) bridge.
    if (this.bridge.owner.hasHost(sessionId)) return;
    this.attached.set(
      sessionId,
      this.bridge.attachSessionHost({
        sessionId,
        provider: () => this.stateFor(sessionId).provider,
        config: () => this.stateFor(sessionId).config,
        // Steered continuations use this host only when no TUI window owns it;
        // a client that sent a message also supplies its own turn's ui bridge.
        ui: this.uiBridge(sessionId, undefined),
        // The session's mode follows the host: a steered turn (a wake, a
        // background job finishing) must keep chat mode's read-only tool set.
        excludeTools: excludeToolsFor(getSession(sessionId)?.mode),
      }),
    );
  }

  // ---- daemon event fan-out ----------------------------------------------

  private handleDaemonMsg(sessionId: string, msg: Record<string, unknown>): void {
    if (msg.type === "event") {
      const ev = msg.event as { type?: string } | undefined;
      this.hooks.push(sessionId, {
        event: "agent",
        sessionId,
        turnId: msg.turnId,
        data: ev,
      });
      // usage/model/title updates — let open browsers refresh status lazily
      if (ev?.type === "done") {
        this.hooks.push(undefined, { event: "sessions.changed" });
      }
    } else if (msg.type === "running") {
      this.hooks.push(sessionId, {
        event: "session.running",
        sessionId,
        running: msg.running === true,
        queued: typeof msg.queued === "number" ? msg.queued : 0,
      });
    } else if (msg.type === "steers") {
      this.hooks.push(sessionId, {
        event: "session.steers",
        sessionId,
        steers: msg.steers ?? [],
      });
    } else if (msg.type === "turn_end") {
      this.hooks.push(sessionId, {
        event: "agent.turn_end",
        sessionId,
        turnId: msg.turnId,
        reason: msg.reason,
      });
    } else if (msg.type === "error") {
      this.hooks.push(sessionId, {
        event: "notice",
        sessionId,
        kind: "error",
        text: String(msg.message ?? "turn error"),
      });
    }
  }

  // ---- public operations called by server.ts ------------------------------

  sessions(limit = 100, cwd?: string, offset?: number, mode?: ChatMode): SessionSummary[] {
    return listSessions(limit, cwd, offset, mode).map((s) => ({
      id: s.id,
      title: s.title,
      cwd: s.cwd,
      model: s.model,
      provider: s.provider,
      updatedAt: s.updated_at,
      createdAt: s.created_at,
      tokens: (s.prompt_tokens ?? 0) + (s.completion_tokens ?? 0),
      preview: s.preview,
      running: this.bridge.owner.turnRunning(s.id),
      mode: chatModeOf(s.mode),
    }));
  }

  /** One page of one folder's sessions, plus whether older rows remain. */
  sessionPage(
    cwd: string | undefined,
    offset: number,
    limit: number,
    mode?: ChatMode,
  ): {
    items: SessionSummary[];
    hasMore: boolean;
  } {
    const rows = this.sessions(limit + 1, cwd, offset, mode);
    return { items: rows.slice(0, limit), hasMore: rows.length > limit };
  }

  /** Folder rows for the sidebar: cwd, session count, latest activity, whether a turn is running in it. */
  folders(mode?: ChatMode): { cwd: string; count: number; updatedAt: number; running: boolean }[] {
    return listSessionFolders(mode).map((f) => ({
      cwd: f.cwd,
      count: f.count,
      updatedAt: f.updatedAt,
      running: f.ids.some((id) => this.bridge.owner.turnRunning(id)),
    }));
  }

  /** Substring search over id/title/cwd/model/preview (same text the CLI picker searches). */
  searchSessions(q: string, limit = 50, mode?: ChatMode): SessionSummary[] {
    const needle = q.trim().toLowerCase();
    const all = this.sessions(Math.min(2000, Math.max(limit, 200)), undefined, 0, mode);
    if (!needle) return all.slice(0, limit);
    return all
      .filter((s) =>
        `${s.id} ${s.title ?? ""} ${s.cwd} ${s.model} ${s.preview ?? ""}`
          .toLowerCase()
          .includes(needle),
      )
      .slice(0, limit);
  }

  /** The session's cwd, or null for an unknown id — workspace reads trust this, not the client. */
  sessionCwd(id: string): string | null {
    return getSession(id)?.cwd ?? null;
  }

  createSession(cwd?: string, mode?: ChatMode): { id: string } {
    const m = chatModeOf(mode);
    const base = this.baseConfig();
    let dir: string;
    if (m === "chat") {
      // Chats are not tied to a project: every chat session lives under the
      // one configured chat directory, whatever cwd the caller suggested.
      dir = resolveChatCwd(base);
      try {
        mkdirSync(dir, { recursive: true });
      } catch {}
    } else {
      const want = cwd && cwd.trim() ? cwd.trim() : process.cwd();
      dir = want;
      try {
        // Exists and is a directory; otherwise fall back to the daemon's cwd
        // rather than minting a session pointed at `/etc` or a missing path.
        const st = statSync(want);
        if (!st.isDirectory()) dir = process.cwd();
      } catch {
        dir = process.cwd();
      }
    }
    const seed = lastUsedModel() ?? {
      model: base.model,
      provider: base.provider,
    };
    const s = createSession(dir, seed.model, seed.provider, m);
    return { id: s.id };
  }

  /** Switch a session between the full harness and chat's read-only tools.
   *  The gateway's host carries the tool exclusion, so the attach has to be
   *  rebuilt for the new mode — a stale host keeps the old mode's exclusion
   *  on steered turns. */
  changeSessionMode(id: string, mode: ChatMode): { id: string; mode: ChatMode } {
    if (!getSession(id)) throw new Error("no such session");
    if (this.bridge.owner.turnRunning(id))
      throw new Error("cannot change mode while a turn is running");
    const next = setSessionMode(id, mode);
    const detach = this.attached.get(id);
    if (detach) {
      detach();
      this.attached.delete(id);
      this.ensureHost(id);
    }
    this.hooks.push(undefined, { event: "sessions.changed" });
    return { id, mode: next };
  }

  renameSession(id: string, title: string): void {
    setRefTitle(id, title);
    this.hooks.push(undefined, { event: "sessions.changed" });
  }

  forkSession(id: string, uptoSeq?: number): { id: string } {
    const f = forkSession(id, uptoSeq);
    if (!f) throw new Error(`no session ${id}`);
    this.hooks.push(undefined, { event: "sessions.changed" });
    return { id: f.id };
  }

  deleteSession(id: string): { ok: boolean } {
    if (this.bridge.owner.turnRunning(id))
      throw new Error("cannot delete a session while a turn is running on it");
    if (this.bridge.owner.hasPending(id))
      throw new Error("cannot delete a session with a queued turn");
    // Drop everything this engine holds for the session before deleting it:
    // watch refs, the installed host, open prompts.
    for (const [pid, sid] of [...this.promptSessions]) {
      if (sid === id) this.cancelPrompt(pid);
    }
    for (let n = this.watchCount.get(id) ?? 0; n > 0; n--) this.unwatch(id);
    const ok = deleteSession(id);
    void fireSessionEnd(id, "delete").catch(() => {});
    this.hooks.push(undefined, { event: "sessions.changed" });
    return { ok };
  }

  sessionInfo(id: string): Record<string, unknown> | null {
    const s = getSession(id);
    if (!s) return null;
    if (this.watchCount.get(id)) this.ensureHost(id);
    const st = this.stateFor(id);
    return {
      id: s.id,
      title: s.title,
      cwd: s.cwd,
      model: st.provider.model,
      storedModel: s.model,
      provider: st.provider.label ?? st.provider.provider,
      updatedAt: s.updated_at,
      createdAt: s.created_at,
      running: this.bridge.owner.turnRunning(id),
      steers: this.bridge.owner.peekSteer(id),
      usage: this.usage(id),
      mode: chatModeOf(s.mode),
    };
  }

  transcript(id: string, before?: number, limit?: number, includeHidden?: boolean, stampOnly?: string): TranscriptPage {
    return transcriptPage(id, { before, limit, includeHidden, stampOnly });
  }

  usage(id: string): UsageInfo {
    if (!getSession(id)) throw new Error("no such session");
    const st = this.stateFor(id);
    const u = sessionUsage(id);
    const last = lastPromptTokens(id);
    const budget = modelBudget(st.provider.model);
    const cfg = this.baseConfig();
    // The context figure is sessionContextTokens (the TUI's number): the last
    // provider report plus a chars/4 estimate of what has been appended since.
    // Dividing `last` alone by the window read far below what is on the wire
    // whenever a step appended tool output after the last call. Spelled out
    // here (rather than calling sessionContextTokens) so `lastPromptTokens` is
    // read ONCE per poll, not twice.
    const contextTokens = Math.max(last, estimateViewTokens(id));
    // Cost is a plugin surface (bundled:cost), not a core number — hidden when
    // the plugin is disabled or the catalog has no rate for this model. Priced
    // from the `u` already in hand (same math sessionCost does) rather than
    // calling sessionCost: that reads sessionUsage again, doubling the read on
    // every status poll.
    const rate = bundledDisabled("bundled:cost", cfg.disabledPlugins ?? [])
      ? null
      : rateFor(st.provider.model);
    let cost: number | undefined;
    if (rate) {
      const cached = Math.min(u.cached, u.prompt);
      cost =
        ((u.prompt - cached) * rate.input +
          cached * (rate.cacheRead ?? rate.input) +
          u.completion * rate.output) /
        1e6;
    }
    return {
      ...u,
      last,
      contextTokens,
      window: budget.contextWindow,
      ratio: budget.contextWindow > 0 ? contextTokens / budget.contextWindow : 0,
      model: st.provider.model,
      provider: st.provider.label ?? st.provider.provider ?? "openai-compatible",
      baseUrl: st.provider.baseUrl,
      ...(cost !== undefined ? { cost } : {}),
      ...((st.provider.sampling?.reasoningEffort as string | undefined) ?? cfg.reasoningEffort
        ? {
            reasoningEffort:
              (st.provider.sampling?.reasoningEffort as string | undefined) ?? cfg.reasoningEffort,
          }
        : {}),
    } as UsageInfo;
  }

  statusBar(id: string): Record<string, unknown> {
    if (!getSession(id)) return { running: false, steers: [], usage: null, todos: [], opsCount: 0, hiddenCount: 0 };
    return {
      running: this.bridge.owner.turnRunning(id),
      steers: this.bridge.owner.peekSteer(id),
      queued: this.bridge.queuedCount?.(id) ?? 0,
      usage: this.usage(id),
      todos: this.todos(id),
      opsCount: opsCount(id),
      hiddenCount: projectView(id).filter((n) => n.deleted).length,
    };
  }

  todos(id: string): TodoItem[] {
    if (!getSession(id)) return [];
    return getTodos(id) ?? [];
  }

  sendMessage(args: {
    sessionId: string;
    text: string;
    lit?: boolean;
    clientId?: number;
    attachments?: { mimeType: string; data: string; filename?: string }[];
  }): Record<string, unknown> {
    const { sessionId, text } = args;
    const raw = text;
    if (!getSession(sessionId)) throw new Error("no such session");
    // Base64 inflates ~4/3: cap the whole attachment set like a mention does.
    let attBytes = 0;
    for (const a of args.attachments ?? []) {
      if (!a || !a.data || !a.mimeType) continue;
      attBytes += Math.floor((String(a.data).length * 3) / 4);
      if (attBytes > MAX_ATTACH_BYTES)
        throw new Error(
          `attachments are too large — the cap is ${MAX_ATTACH_BYTES / 1e6}MB per message`,
        );
    }
    const attachments: MediaPart[] = (args.attachments ?? [])
      .filter((a) => a.data && a.mimeType)
      .map((a) => ({ mimeType: a.mimeType, data: a.data, ...(a.filename ? { filename: a.filename } : {}) }));
    if (!raw && !attachments.length) throw new Error("empty message");
    const trimmed = raw.trim();

    // `!cmd` shell (TUI parity: only when ! is first character, never after spaces).
    // Chat mode is read-only, so the shell escape is refused rather than only
    // the tools being withheld — `!rm -rf` would otherwise walk around them.
    if (!args.lit && raw.startsWith("!")) {
      if (chatModeOf(getSession(sessionId)?.mode) === "chat")
        return { ok: false, error: "chat mode is read-only — shell is unavailable; switch to Work to run commands" };
      void this.runShell(sessionId, trimmed.slice(1).trim());
      return { ok: true, shell: true };
    }
    if (!args.lit && raw.startsWith("/")) {
      // Slash commands run inline; prompt wizard comes back to the asker client
      return this.runCommand(sessionId, trimmed, args.clientId) as unknown as Record<string, unknown>;
    }

    // Mid-turn plain text: TUI parity is queue-when-busy OR steer. The gateway
    // sends plain text as a normal turn via the shared queue (serialized per
    // session by the daemon) unless `steer` is requested explicitly.
    const st = this.stateFor(sessionId);
    // Confined: a browser client must not inline files outside the session cwd
    // via `@/etc/passwd` or `@../../secret`.
    const men = expandMentions(raw, st.cwd, st.provider.model, { confine: true });
    if (men.error) throw new Error(men.error);
    const media: MediaPart[] = [...men.media, ...attachments];
    const files = [...(men.files ?? [])];
    this.ensureHost(sessionId);
    const { turnId, queued } = this.bridge.enqueueTurn({
      sessionId,
      text: men.text,
      msg: {
        provider: st.provider,
        config: st.config,
        source: "gateway",
        ...(excludeToolsFor(getSession(sessionId)?.mode)
          ? { excludeTools: excludeToolsFor(getSession(sessionId)?.mode) }
          : {}),
        ...(media.length ? { media } : {}),
      },
      ui: this.uiBridge(sessionId, args.clientId),
    });
    if (files.length) {
      this.hooks.push(sessionId, {
        event: "notice",
        sessionId,
        kind: "info",
        text: `inlined ${files.length} file(s) into context`,
      });
    }
    this.hooks.push(undefined, { event: "sessions.changed" });
    return { ok: true, turnId, queued };
  }

  /** Explicit steer into the running turn's queue (Ctrl+S equivalent). */
  steer(sessionId: string, text: string): { ok: boolean } {
    if (!text.trim()) return { ok: false };
    this.ensureHost(sessionId);
    this.bridge.owner.steer(sessionId, text);
    return { ok: true };
  }

  withdraw(sessionId: string, index?: number): { text?: string } {
    return { text: this.bridge.owner.withdrawSteer(sessionId, index) };
  }

  /** `/view` as data: the same lines the command prints, for a web panel. */
  contextView(sessionId: string): { text: string; lines: string[]; visible: number; est: number } {
    if (!getSession(sessionId)) return { text: "no such session", lines: [], visible: 0, est: 0 };
    const nodes = projectView(sessionId);
    const visible = nodes.filter((n) => !n.deleted);
    const lines = visible.slice(-30).map((n) =>
      `[${n.msg.seq}] ${n.msg.role.padEnd(9)} ${String(n.content).replace(/\n/g, " ").slice(0, 70)}`,
    );
    const est = viewTokenEstimate(nodes);
    return {
      text: `(last 30 visible of ${visible.length}; ~${est} est tok)\n${lines.join("\n")}`,
      lines,
      visible: visible.length,
      est,
    };
  }

  /** `/prune` as an RPC: the mutates gate keeps the command refused, so the
   *  web context panel calls this instead. Dry run unless `confirm` is set. */
  prune(
    sessionId: string,
    opts: { mode?: string; confirm?: boolean } = {},
  ): { output: string; applied: boolean } {
    if (!getSession(sessionId)) throw new Error("no such session");
    const mode = (opts.mode ?? "hidden") as PruneMode;
    if (!PRUNE_MODES.includes(mode)) throw new Error(`unknown prune mode: ${mode}`);
    const report = pruneSession(sessionId, { mode, dryRun: opts.confirm !== true });
    if (report.applied) this.notifyStoreChanged(sessionId, `prune ${mode}`);
    return { output: formatPruneReport(report), applied: report.applied };
  }

  abort(sessionId: string): { ok: boolean } {
    const ok = this.bridge.abortSession(sessionId);
    // Any prompt this session had open can never be answered by the aborted
    // turn now — drop them so the PromptSession and its closure do not leak.
    for (const [id, sid] of [...this.promptSessions]) {
      if (sid === sessionId) this.cancelPrompt(id);
    }
    // `!cmd` shells belong to the session too: an abort must not leave them running.
    for (const pid of this.shells.get(sessionId) ?? []) killTree(pid);
    this.shells.delete(sessionId);
    return { ok };
  }

  /** A WS client went away: cancel prompts it owned so they never leak. */
  dropClient(clientId: number): void {
    for (const [id, owner] of [...this.promptOwners]) {
      if (owner === clientId) this.cancelPrompt(id);
    }
  }

  // ---- context surgery (`ctx` tool semantics for the human) ---------------

  applyContextOps(
    sessionId: string,
    ops: (
      | { op: "delete"; ids: number[]; summary?: string }
      | { op: "restore"; ids: number[] }
      | { op: "replace"; id: number; content: string }
      | { op: "search"; pattern: string; role?: string; limit?: number }
      | { op: "delete_by_query"; pattern: string; role?: string; all?: boolean }
    )[],
  ): { ok: boolean; applied: number; message: string; hits?: { seq: number; role: string; snippet: string }[] } {
    if (!getSession(sessionId)) throw new Error("no such session");
    const viewOps: ViewOp[] = [];
    const hits: { seq: number; role: string; snippet: string }[] = [];
    // Same semantics as the `ctx` tool's search (visible nodes, snippet window).
    const search = (pattern: string, role?: string, limit = 30) => {
      let re: RegExp;
      try {
        re = new RegExp(pattern);
      } catch (e) {
        throw new Error(`bad pattern: ${(e as Error).message}`, { cause: e });
      }
      const out: { seq: number; role: string; snippet: string }[] = [];
      let total = 0;
      for (const n of projectView(sessionId).filter((x) => !x.deleted)) {
        if (role && n.msg.role !== role) continue;
        const line = n.content.replace(/\s+/g, " ").trim();
        const at = line.search(re);
        if (at < 0) continue;
        total++;
        if (out.length >= limit) continue;
        const from = Math.max(0, at - 60);
        const slice = line.slice(from, from + 120);
        out.push({ seq: n.msg.seq, role: n.msg.role, snippet: `${from > 0 ? "…" : ""}${slice}${from + 120 < line.length ? "…" : ""}` });
      }
      return { out, total };
    };
    for (const o of ops) {
      if (o.op === "delete" && o.ids.length)
        viewOps.push({ kind: "delete", ids: o.ids, ...(o.summary ? { summary: o.summary } : {}) });
      else if (o.op === "restore" && o.ids.length)
        viewOps.push({ kind: "restore", ids: o.ids });
      else if (o.op === "replace")
        viewOps.push({ kind: "replace", id: o.id, content: o.content });
      else if (o.op === "search")
        hits.push(...search(o.pattern, o.role, o.limit ?? 30).out);
      else if (o.op === "delete_by_query") {
        const { out, total } = search(o.pattern, o.role, Number.POSITIVE_INFINITY);
        if (!total) throw new Error(`delete_by_query matched nothing for ${JSON.stringify(o.pattern)}`);
        const visible = projectView(sessionId).filter((x) => !x.deleted).length;
        if (total >= visible && !o.all)
          throw new Error(`delete_by_query matches everything visible (${visible} nodes) — pass all:true to confirm`);
        viewOps.push({ kind: "delete", ids: out.map((h) => h.seq) });
      }
    }
    if (!viewOps.length)
      return hits.length ? { ok: true, applied: 0, message: `${hits.length} match(es)`, hits } : { ok: false, applied: 0, message: "no operations" };
    applyViewOps(sessionId, viewOps, "gateway context edit");
    this.notifyStoreChanged(sessionId, `applied ${viewOps.length} context op(s)`);
    return { ok: true, applied: viewOps.length, message: `applied ${viewOps.length} context op(s)`, ...(hits.length ? { hits } : {}) };
  }

  undoContext(sessionId: string): { label: string | null } {
    if (!getSession(sessionId)) throw new Error("no such session");
    const label = undoOp(sessionId);
    if (label) this.notifyStoreChanged(sessionId, `undid: ${label}`);
    return { label };
  }

  redoContext(sessionId: string): { label: string | null } {
    if (!getSession(sessionId)) throw new Error("no such session");
    const label = redoOp(sessionId);
    if (label) this.notifyStoreChanged(sessionId, `redid: ${label}`);
    return { label };
  }

  nodeOps(sessionId: string): { seq: number; kind: string; payload: unknown }[] {
    if (!getSession(sessionId)) return [];
    return allOps(sessionId).map((o) => ({
      seq: o.seq,
      kind: o.kind,
      payload: JSON.parse(o.payload) as unknown,
    }));
  }

  private notifyStoreChanged(sessionId: string, note?: string): void {
    this.hooks.push(sessionId, {
      event: "session.storeChanged",
      sessionId,
      note,
      stamp: transcriptStamp(sessionId, true),
    });
    this.hooks.push(undefined, { event: "sessions.changed" });
  }

  // ---- shell (`!cmd`) ------------------------------------------------------

  private async runShell(sessionId: string, cmd: string): Promise<void> {
    const st = this.stateFor(sessionId);
    this.hooks.push(sessionId, { event: "shell.start", sessionId, cmd });
    let pid = 0;
    try {
      const proc = Bun.spawn(shellArgv(cmd), {
        cwd: st.cwd,
        stdout: "pipe",
        stderr: "pipe",
        stdin: "ignore",
        detached: detachForTree,
        env: childEnv(),
      });
      pid = proc.pid;
      let set = this.shells.get(sessionId);
      if (!set) this.shells.set(sessionId, (set = new Set()));
      set.add(pid);
      // killTree() sends TERM and returns the canceller for its pending KILL;
      // calling `killTree(pid)()` here invoked that canceller immediately and
      // cancelled the SIGKILL, so `!cmd` timeouts never killed a process that
      // ignored TERM. The KILL timer is unref'd, so it never holds the loop open.
      const timer = setTimeout(() => {
        killTree(proc.pid);
      }, 120_000);
      timer.unref?.();
      const [out, err] = await Promise.all([
        readCapped(proc.stdout),
        readCapped(proc.stderr),
      ]);
      clearTimeout(timer);
      const code = await proc.exited;
      const merged = (out + (err ? (out ? "\n[stderr]\n" : "") + err : "")).trimEnd() || "(no output)";
      this.hooks.push(sessionId, {
        event: "shell.end",
        sessionId,
        cmd,
        output: merged,
        code,
      });
    } catch (e) {
      this.hooks.push(sessionId, {
        event: "shell.end",
        sessionId,
        cmd,
        output: `shell error: ${(e as Error).message}`,
        code: -1,
      });
    } finally {
      const set = this.shells.get(sessionId);
      if (set) {
        set.delete(pid);
        if (!set.size) this.shells.delete(sessionId);
      }
    }
  }

  // ---- slash commands + wizards -------------------------------------------

  commandSpecs(): typeof COMMANDS {
    return allCommandSpecs();
  }

  // ---- settings (server-backed config edits) ------------------------------

  /** Validated settings catalog for the UI, read from the daemon's live config. */
  settings(): SettingsSnapshot {
    const snap = this.bridge.config.current();
    return settingsSnapshot(snap.config, snap.path);
  }

  /** Apply a settings patch through the daemon's config controller (one writer,
   *  same atomic save + reload as a TUI `/settings` or `config.set`). Returns
   *  the fresh catalog so the modal re-renders from the file that was written. */
  async updateSettings(patch: Record<string, unknown>): Promise<SettingsSnapshot> {
    const snap = this.bridge.config.current();
    const parsed = parseSettingsPatch(snap.config, patch);
    if (!Object.keys(parsed.values).length && !parsed.deleteKeys.length) return this.settings();
    if (typeof this.bridge.config.set !== "function")
      throw new Error("config is read-only in this host");
    const res = await this.bridge.config.set(parsed.values, parsed.deleteKeys);
    if (!res.ok) throw new Error(res.error ?? "could not save settings");
    return this.settings();
  }


  themeCatalog(): { current: string; themes: Record<string, Theme> } {
    const themes: Record<string, Theme> = { ...THEME_PRESETS };
    for (const p of activePluginList()) {
      for (const [name, t] of Object.entries(p.themes ?? {})) {
        if (!(name in themes) && t) themes[name] = t;
      }
    }
    return { current: themeName(), themes };
  }

  filesAt(cwd: string, query: string): { path: string }[] {
    const skip = new Set([".git", "node_modules", "dist", "build", ".next", "target", ".venv", "venv", "__pycache__", ".cache"]);
    const q = query.toLowerCase();
    const out: { path: string }[] = [];
    const walk = (rel: string, depth: number) => {
      if (out.length >= 80 || depth > 5) return;
      let entries: import("node:fs").Dirent[];
      try {
        entries = readdirSync(join(cwd, rel), { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        if (out.length >= 80) break;
        if (skip.has(e.name)) continue;
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) walk(r, depth + 1);
        else if (!q || r.toLowerCase().includes(q))
          out.push({ path: r.includes(" ") ? `"${r}"` : r });
      }
    };
    walk("", 0);
    return out;
  }

  modelsList(current?: { model: string; label?: string; baseUrl: string }): {
    current: { model: string; label?: string; baseUrl: string };
    groups: {
      label: string;
      options: {
        value: string;
        label: string;
        model: string;
        contextWindow?: number;
        reasoning?: boolean;
        vision?: boolean;
        current?: boolean;
      }[];
    }[];
  } {
    type Opt = {
      value: string;
      label: string;
      model: string;
      contextWindow?: number;
      reasoning?: boolean;
      vision?: boolean;
      current?: boolean;
    };
    const cfg = this.baseConfig();
    const cur = current ?? {
      model: cfg.model,
      ...(cfg.provider ? { label: cfg.provider } : {}),
      baseUrl: resolveProfile(cfg).baseUrl,
    };
    const groups: { label: string; options: Opt[] }[] = [];
    // Kick a background refresh when the cache is cold/stale, exactly like the
    // TUI's /model picker does — otherwise a fresh daemon shows only the
    // current model under "Current endpoint".
    const curProfile = resolveProfile(cfg);
    ensureEndpointModels(cur.baseUrl, curProfile.apiKey, curProfile.format);
    const ep = endpointModels(cur.baseUrl) ?? [];
    const curOpts: Opt[] = ep.slice(0, 80).map((m) => ({
      value: m.id,
      label: m.id,
      model: m.id,
      ...(m.context ? { contextWindow: m.context } : {}),
      ...(m.reasoning ? { reasoning: true } : {}),
      ...(m.inputs?.includes("image") ? { vision: true } : {}),
      ...(m.id === cur.model ? { current: true } : {}),
    }));
    if (!curOpts.some((o) => o.value === cur.model))
      curOpts.unshift({ value: cur.model, label: cur.model, model: cur.model, current: true });
    groups.push({ label: `Current endpoint · ${cur.label ?? "default"}`, options: curOpts });

    for (const [name, p] of Object.entries(cfg.providers ?? {})) {
      const opts: Opt[] = (p.models ?? []).filter((m) => !m.disabled).map((m) => ({
        value: `${name}/${m.id}`,
        label: m.id,
        model: m.id,
        ...(m.contextWindow ? { contextWindow: m.contextWindow } : {}),
        ...(m.id === cur.model && cur.label === name ? { current: true } : {}),
      }));
      if (opts.length) groups.push({ label: `Profile · ${name}`, options: opts });
    }

    for (const preset of providerPresets().slice(0, 20)) {
      const opts: Opt[] = (preset.models ?? []).slice(0, 20).map((m) => {
        const id = typeof m === "string" ? m : m.id;
        const info = typeof m === "string" ? undefined : m;
        return {
          value: `${preset.id}/${id}`,
          label: id,
          model: id,
          ...(info?.context ? { contextWindow: info.context } : {}),
        };
      });
      if (opts.length) groups.push({ label: `Catalog · ${preset.name}`, options: opts });
    }
    return { current: cur, groups };
  }

  complete(line: string): { name: string; usage?: string; desc?: string }[] {
    return matchCommands(line).map((c) => ({
      name: c.name,
      ...(c.usage ? { usage: c.usage } : {}),
      desc: c.desc,
    }));
  }

  cancelPrompt(promptId: string, clientId?: number): void {
    const owner = this.promptOwners.get(promptId);
    // A prompt is answered/cancelled only by the client that opened it (when
    // it has an owner); another tab or a cross-origin caller must not drive it.
    if (
      clientId !== undefined &&
      owner !== undefined &&
      owner !== clientId
    )
      return;
    const p = this.prompts.get(promptId);
    this.prompts.delete(promptId);
    this.promptOwners.delete(promptId);
    this.promptSessions.delete(promptId);
    this.promptFollowUps.delete(promptId);
    p?.cancel();
  }

  private applyCommandResult(
    sessionId: string,
    res: CommandResult | null,
    clientId?: number,
  ): CommandReply {
    if (!res) return { handled: false };
    if (res.reload) void this.bridge.config.reload("command");
    if (res.storeChanged) this.notifyStoreChanged(sessionId, res.output);
    const out: CommandReply = {
      handled: true,
      ...(res.output ? { output: res.output } : {}),
      ...(res.newSessionId ? { newSessionId: res.newSessionId } : {}),
      ...(res.exit ? { exit: true } : {}),
      ...(res.storeChanged ? { storeChanged: true } : {}),
    };
    if (res.picker) out.picker = res.picker.kind;
    if (res.task) {
      const task = res.task;
      out.busy = true;
      void (async () => {
        try {
          const text = await task();
          if (res.reload) void this.bridge.config.reload("command");
          if (clientId !== undefined)
            this.hooks.pushClient(clientId, {
              event: "command.result",
              sessionId,
              async: true,
              result: { handled: true, output: text },
            });
        } catch (e) {
          if (clientId !== undefined)
            this.hooks.pushClient(clientId, {
              event: "command.result",
              sessionId,
              async: true,
              result: { handled: true, output: `error: ${(e as Error).message ?? e}` },
            });
        }
      })();
    }
    if (res.submit) {
      const submitText = res.submit;
      setTimeout(() => {
        this.ensureHost(sessionId);
        this.bridge.enqueueTurn({
          sessionId,
          text: submitText,
          msg: {
            source: "gateway",
            provider: this.stateFor(sessionId).provider,
            ...(excludeToolsFor(getSession(sessionId)?.mode)
              ? { excludeTools: excludeToolsFor(getSession(sessionId)?.mode) }
              : {}),
          },
          ui: this.uiBridge(sessionId, clientId),
        });
      }, 0);
    }
    // A continuation (`/continue`) is a turn with no user message: the daemon
    // hangs the step chain off an already-landed message and carries the
    // prefill, exactly as a wake-driven continuation does.
    if (res.continueTurn) {
      const c = res.continueTurn;
      setTimeout(() => {
        this.ensureHost(sessionId);
        this.bridge.enqueueTurn({
          sessionId,
          text: "",
          msg: {
            source: "gateway",
            provider: this.stateFor(sessionId).provider,
            continuationParentId: c.parentId,
            ...(excludeToolsFor(getSession(sessionId)?.mode)
              ? { excludeTools: excludeToolsFor(getSession(sessionId)?.mode) }
              : {}),
            ...(c.prefill ? { prefill: c.prefill } : {}),
          },
          ui: this.uiBridge(sessionId, clientId),
        });
      }, 0);
    }
    return out;
  }

  /** Execute a CommandResult, opening a PromptSession when it has steps. */
  private runResultChain(
    sessionId: string,
    initial: CommandResult | null,
    clientId?: number,
  ): CommandReply {
    if (initial?.prompt)
      return this.openPrompt(sessionId, initial.prompt, clientId);
    return this.applyCommandResult(sessionId, initial, clientId);
  }

  private promptFollowUps = new Map<
    string,
    (answers: Record<string, string> | null) => CommandReply
  >();

  private openPrompt(
    sessionId: string,
    req: PromptRequest,
    clientId?: number,
  ): CommandReply {
    const pid = `q${randomBytes(6).toString("hex")}`;
    const ps = new PromptSession(pid, sessionId, req.title, req.steps, () => {
      this.prompts.delete(pid);
      this.promptOwners.delete(pid);
      this.promptSessions.delete(pid);
    });
    this.promptSessions.set(pid, sessionId);
    if (clientId !== undefined) this.promptOwners.set(pid, clientId);
    this.promptFollowUps.set(pid, (answers) => {
      if (!answers) return { handled: true };
      try {
        return this.runResultChain(
          sessionId,
          req.run(answers, this.stateFor(sessionId)),
          clientId,
        );
      } catch (e) {
        return {
          handled: true,
          output: `error: ${(e as Error).message ?? e}`,
        };
      }
    });
    this.prompts.set(pid, ps);
    return { handled: true, prompt: ps.view() };
  }

  runCommand(sessionId: string, input: string, clientId?: number): CommandReply {
    const word = input.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
    const spec = findCommand(word);
    // `CommandSpec.mutates` was written for exactly this boundary: a browser
    // tab must not run /upgrade (replaces the binary), /login (writes keys),
    // /plugin add, /settings, /export /import /share (arbitrary host paths).
    if (spec?.mutates)
      return {
        handled: true,
        refused: true,
        output: `${spec.name} changes this machine — run it in the terminal`,
      };
    // Session-independent commands answer without creating a session.
    if (!sessionId && spec && !input.trim().split(/\s+/)[1] && STATELESS_COMMANDS.has(spec.name)) {
      const cfg = this.baseConfig();
      const st: HarnessState = {
        sessionId: "",
        cwd: process.cwd(),
        provider: { ...this.bridge.config.current().provider },
        config: cfg,
        configPath: effectiveConfigPath(),
      };
      const res = runSlashCommand(input, st);
      return res ? this.applyCommandResult("", res, clientId) : { handled: false };
    }
    if (!getSession(sessionId)) return { handled: true, output: "no such session" };
    const st = this.stateFor(sessionId);
    if (spec?.name === "/sessions" && !input.trim().split(/\s+/)[1]) {
      return { handled: true, picker: "sessions" };
    }
    if (spec?.name === "/new" && !input.trim().split(/\s+/)[1]) {
      const s = this.createSession(st.cwd);
      return { handled: true, newSessionId: s.id };
    }
    if (spec?.name === "/model" && !input.trim().split(/\s+/)[1]) {
      return { handled: true, picker: "models" };
    }
    if (spec?.name === "/theme" && !input.trim().split(/\s+/)[1]) {
      return { handled: true, picker: "themes" };
    }

    const res = runSlashCommand(input, st);
    if (!res) return { handled: false };
    const reply = this.runResultChain(sessionId, res, clientId);
    if (
      spec?.name === "/theme" &&
      !reply.prompt &&
      reply.output?.startsWith("theme:")
    ) {
      const arg = input.trim().slice(word.length).trim();
      return { ...reply, theme: arg };
    }
    return reply;
  }

  /** Answer a command prompt or bridge prompt, returning next view or final reply. */
  promptAnswer(
    clientId: number,
    promptId: string,
    input: {
      index?: number;
      value?: string;
      filter?: string;
      custom?: boolean;
      filterOnly?: boolean;
    },
  ): { done: boolean; prompt?: PromptView; result?: CommandReply } {
    const p = this.prompts.get(promptId);
    if (!p) return { done: true };
    const owner = this.promptOwners.get(promptId);
    // Ownership: a prompt opened by one client is driven only by that client.
    if (owner !== undefined && owner !== clientId) return { done: true };
    const finished = p.answer(input);
    if (!finished) return { done: false, prompt: p.view() };
    this.prompts.delete(promptId);
    this.promptOwners.delete(promptId);
    this.promptSessions.delete(promptId);
    const follow = this.promptFollowUps.get(promptId);
    if (follow) {
      this.promptFollowUps.delete(promptId);
      const res = follow(p.answers);
      return { done: true, result: res };
    }
    return { done: true };
  }

  // ---- plugin extension points (methods / routes / panels) ----------------

  pluginContributions(): {
    name: string;
    title?: string;
    methods: string[];
    routes: string[];
    panels: { id: string; title: string; url: string }[];
  }[] {
    const out: ReturnType<GatewayEngine["pluginContributions"]> = [];
    for (const p of activePluginList()) {
      if (!p.gateway) continue;
      out.push({
        name: p.name,
        methods: Object.keys(p.gateway.methods ?? {}),
        routes: Object.keys(p.gateway.routes ?? {}),
        panels: Object.entries(p.gateway.panels ?? {}).map(([id, panel]) => ({
          id,
          title: panel.title,
          url: `/plugin/${encodeURIComponent(p.name)}/${encodeURIComponent(id)}.html`,
        })),
      });
    }
    return out;
  }
}

import { activePlugins as activePluginList, fireSessionEnd } from "../plugins/load.ts";
