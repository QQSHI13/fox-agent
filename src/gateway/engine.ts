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
import { readdirSync } from "node:fs";
import { join } from "node:path";
import {
  allOps,
  applyViewOps,
  createSession,
  deleteSession,
  forkSession,
  getSession,
  lastPromptTokens,
  lastUsedModel,
  listSessions,
  redoOp,
  sessionUsage,
  setRefTitle,
  undoOp,
  type ViewOp,
} from "../store/db.ts";
import { projectView } from "../context/view.ts";
import { getTodos, type TodoItem } from "../plugins/bundled/todo.ts";
import { viewTokenEstimate } from "../context/render.ts";
import { modelBudget } from "../context/budget.ts";
import { expandMentions } from "../core/mentions.ts";
import { childEnv } from "../core/childenv.ts";
import { shellPath } from "../core/shell.ts";
import { endpointModels } from "../providers/endpointmodels.ts";
import { providerPresets } from "../providers/modelsdev.ts";
import type { MediaPart } from "../providers/types.ts";
import type { Config } from "../core/config.ts";
import { effectiveConfigPath, resolveProfile } from "../core/config.ts";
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
import { killTree } from "../tools/exec.ts";
import type { GatewayBridge } from "./types.ts";
import { PromptSession, type PromptView } from "./wizard.ts";
import { transcriptPage, type TranscriptPage } from "./transcript.ts";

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

  // ---- session & model resolution ----------------------------------------

  private baseConfig(): Config {
    return this.bridge.config.current().config;
  }

  /** Provider + HarnessState for one session, reading its stored model override. */
  stateFor(sessionId: string): HarnessState {
    const cfg = this.baseConfig();
    const s = getSession(sessionId);
    const cwd = s?.cwd ?? process.cwd();
    const state: HarnessState = {
      sessionId,
      cwd,
      provider: { ...this.bridge.config.current().provider },
      config: { ...cfg, projectInstructions: this.bridge.config.configFor(cwd).projectInstructions },
      configPath: effectiveConfigPath(),
      interactive: true,
    };
    if (s) applySessionModel(s, state);
    return state;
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

  sessions(limit = 100, cwd?: string): SessionSummary[] {
    return listSessions(limit, cwd).map((s) => ({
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
    }));
  }

  createSession(cwd?: string): { id: string } {
    const dir = cwd && cwd.trim() ? cwd.trim() : process.cwd();
    const seed = lastUsedModel() ?? {
      model: this.baseConfig().model,
      provider: this.baseConfig().provider,
    };
    const s = createSession(dir, seed.model, seed.provider);
    return { id: s.id };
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
    const ok = deleteSession(id);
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
    };
  }

  transcript(id: string, before?: number, limit?: number, includeHidden?: boolean): TranscriptPage {
    return transcriptPage(id, { before, limit, includeHidden });
  }

  usage(id: string): UsageInfo {
    const st = this.stateFor(id);
    const u = sessionUsage(id);
    const last = lastPromptTokens(id);
    const budget = modelBudget(st.provider.model);
    const cfg = this.baseConfig();
    return {
      ...u,
      last,
      contextTokens: last || viewTokenEstimate(projectView(id)),
      window: budget.contextWindow,
      ratio: budget.contextWindow > 0 ? (last || 0) / budget.contextWindow : 0,
      model: st.provider.model,
      provider: st.provider.label ?? st.provider.provider ?? "openai-compatible",
      baseUrl: st.provider.baseUrl,
      ...(cfg.reasoningEffort ? { reasoningEffort: cfg.reasoningEffort } : {}),
    } as UsageInfo;
  }

  statusBar(id: string): Record<string, unknown> {
    return {
      running: this.bridge.owner.turnRunning(id),
      steers: this.bridge.owner.peekSteer(id),
      usage: this.usage(id),
      todos: this.todos(id),
      opsCount: allOps(id).length,
      hiddenCount: projectView(id).filter((n) => n.deleted).length,
    };
  }

  todos(id: string): TodoItem[] {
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
    const attachments: MediaPart[] = (args.attachments ?? [])
      .filter((a) => a.data && a.mimeType)
      .map((a) => ({ mimeType: a.mimeType, data: a.data, ...(a.filename ? { filename: a.filename } : {}) }));
    if (!raw && !attachments.length) throw new Error("empty message");
    const trimmed = raw.trim();

    // `!cmd` shell (TUI parity: only when ! is first character, never after spaces)
    if (!args.lit && raw.startsWith("!")) {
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
    const men = expandMentions(raw, st.cwd, st.provider.model);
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

  withdraw(sessionId: string): { text?: string } {
    return { text: this.bridge.owner.withdrawSteer(sessionId) };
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
    )[],
  ): { ok: boolean; applied: number; message: string } {
    const viewOps: ViewOp[] = [];
    for (const o of ops) {
      if (o.op === "delete" && o.ids.length)
        viewOps.push({ kind: "delete", ids: o.ids, ...(o.summary ? { summary: o.summary } : {}) });
      else if (o.op === "restore" && o.ids.length)
        viewOps.push({ kind: "restore", ids: o.ids });
      else if (o.op === "replace")
        viewOps.push({ kind: "replace", id: o.id, content: o.content });
    }
    if (!viewOps.length) return { ok: false, applied: 0, message: "no operations" };
    applyViewOps(sessionId, viewOps, "gateway context edit");
    this.notifyStoreChanged(sessionId, `applied ${viewOps.length} context op(s)`);
    return { ok: true, applied: viewOps.length, message: `applied ${viewOps.length} context op(s)` };
  }

  undoContext(sessionId: string): { label: string | null } {
    const label = undoOp(sessionId);
    if (label) this.notifyStoreChanged(sessionId, `undid: ${label}`);
    return { label };
  }

  redoContext(sessionId: string): { label: string | null } {
    const label = redoOp(sessionId);
    if (label) this.notifyStoreChanged(sessionId, `redid: ${label}`);
    return { label };
  }

  nodeOps(sessionId: string): { seq: number; kind: string; payload: unknown }[] {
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
      stamp: this.transcript(sessionId, undefined, 1).stamp,
    });
    this.hooks.push(undefined, { event: "sessions.changed" });
  }

  // ---- shell (`!cmd`) ------------------------------------------------------

  private async runShell(sessionId: string, cmd: string): Promise<void> {
    const st = this.stateFor(sessionId);
    this.hooks.push(sessionId, { event: "shell.start", sessionId, cmd });
    let pid = 0;
    try {
      const proc = Bun.spawn([shellPath(), "-c", cmd], {
        cwd: st.cwd,
        stdout: "pipe",
        stderr: "pipe",
        stdin: "ignore",
        detached: true,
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
          msg: { source: "gateway", provider: this.stateFor(sessionId).provider },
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
    const st = this.stateFor(sessionId);
    const word = input.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
    const spec = findCommand(word);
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

import { activePlugins as activePluginList } from "../plugins/load.ts";
