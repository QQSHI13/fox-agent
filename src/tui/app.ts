// fox-agent TUI v5 — custom ANSI renderer (no framework). Immediate-mode paint,
// row-diffed flushing, explicit frame scheduling: keystrokes, stream deltas
// and the spinner tick all just mark dirty; the frame loop owns the tty.
import { openTerm, type Term } from "./term.ts";
import { clipRead, clipWrite, osc52Encode } from "./clipboard.ts";
export { osc52Encode };
import { appendFileSync, watch, type FSWatcher } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PushCompositor, Plane, charWidth, type Style } from "./screen.ts";
import { computed, counter, effect, flushNow, setScheduler, signal, type Disposable } from "./reactive.ts";
import { computeFrame, dockRows, itemEdgeSpan, scrollbarScrollTop, viewportHeight, contentOrigin, contentOriginForChip, contentWidth, scrollPositionLabel, type CountEntry, type Frame, type FrameInput, type TranscriptSource } from "./layout.ts";
import { activePlugins, setRepaintHandler } from "../plugins/load.ts";
import { setRestartHandler } from "../core/restart.ts";
import type { TuiRegionPlane, TuiWrapOptions } from "../plugins/types.ts";
import { createDecoder, chordOf, normalizeChord, type Key } from "./keys.ts";
import { graphemeBack, graphemeForward, type Ch } from "./edit.ts";
import {
  extractSelection,
  gestureFor,
  rowCells,
  selRangeForRow,
  wordRangeAt,
  type Anchor,
  type PressState,
} from "./select.ts";
import { renderMarkdown } from "./markdown.ts";
import { codeContRow, codeGutterRow, wrapCodeAware } from "./markdown.ts";
import { createPlainRows, createStreamRows, isStreamRewind } from "./rows.ts";
import { wrapProse, wrapSegs, wrapText, type Seg } from "./wrap.ts";
import { createInputModule, type InputModule, type InputLayout } from "./input.ts";
import { Picker, type PickerAction, type PickerRow } from "./picker.ts";
import { sessionRows, setPickerWheelStep } from "./pickerui.ts";
import { VERSION } from "../core/version.ts";
import type { AgentEvent } from "../core/events.ts";
import { steer, peekSteer, withdrawSteer, attachHost, detachHost, abortTurn, adoptTurnController } from "../loop/steer.ts";
import { abortRemote, attachRemote, detachRemote, peekRemote, ownerReload, registerUiBridge, waitOwnerReload, runningRemote, sessionEndRemote, steerRemote, subscribeSession } from "../owner/client.ts";
import { pollDisplayStamp, projectDisplay, replacedContent, type DisplayNode } from "../context/display.ts";
import { sessionContextTokens } from "../context/budget.ts";
import { lookupModel } from "../providers/models.ts";
import { bundledDisabled } from "../plugins/bundled.ts";
import { costSegment } from "../plugins/bundled/cost.ts";
import { sessionsDir } from "../core/paths.ts";
import { allMessagesLite, applyViewOps, createSession, forkSession, getMessage, getSession, kvGet, kvSet, pinSession, unpinSession, type MessageRow } from "../store/db.ts";

import {
  runSlashCommand,
  matchCommands,
  helpText,
  providerDisplayName,
  sessionList,
  relTime,
  shortResumeArg,
  type CommandSpec,
  type HarnessState,
  type PickerRequest,
  type PromptRequest,
} from "../commands.ts";
import { resolveField, type UiBridge } from "../core/ui.ts";
import { createWizard, type PromptState, type Wizard } from "./wizard.ts";
import { childEnv } from "../core/childenv.ts";
import { shellPath } from "../core/shell.ts";
import { killTree } from "../tools/exec.ts";
import { droppedPath, expandMentions } from "../core/mentions.ts";
import { diagnoseProviderError } from "../core/errors.ts";
import { liveTheme, setTheme, theme, themeName, type Theme } from "./themes.ts";
import { diffSegs, jsonSegs, statusSegs, pathSegs, wordDiff, ansiSegs, highlightVersion } from "./highlight.ts";
import { argsSummary, argsFull, argsJson, keepTail, diffTouchKeys } from "./helpers.ts";
export { argsSummary, argsFull, argsJson, keepTail, diffTouchKeys };

import { nodeToItems as buildNodeItems, type Item, type ItemKind, type CallMaps } from "../view/model.ts";
import { arrayItemSource, concatSources, overlaySources, VirtualTranscript } from "./transcript.ts";
import { foxMarkAnsi } from "./logo.ts";
export type { Item, ItemKind };

/**
 * TUI display caps — configurable via tuiCollapsedChars / tuiKeptChars. Set by
 * startTui from the loaded config; module-level because the render helpers that
 * read them predate the config plumbing.
 */
let COLLAPSED_TOOL_CHARS = 240;
let KEPT_TOOL_CHARS = 4_000;
/**
 * Called once when the caps actually move. startTui registers a hook that
 * drops its closure-local row memo and bumps the transcript count revision, so
 * a live /settings change cannot leave paint and count on different caps.
 */
let tuiCapsHook: (() => void) | null = null;
export function onTuiCapsChange(hook: (() => void) | null): void {
  tuiCapsHook = hook;
}
export function setTuiCaps(collapsed: number, kept: number): void {
  if (collapsed === COLLAPSED_TOOL_CHARS && kept === KEPT_TOOL_CHARS) return;
  COLLAPSED_TOOL_CHARS = collapsed;
  KEPT_TOOL_CHARS = kept;
  tuiCapsHook?.();
}

/**
 * Scrollbar on/off (config `tuiScrollbar`, default on). When off there is no
 * reserved column: buildRows wraps at full width and the mouse scrub is dead.
 */
let SCROLLBAR = true;
/** FOX_AGENT_FRAMEPROFILE=<file>: per-frame phase timings land there (perf work). */
const PROF = process.env.FOX_AGENT_FRAMEPROFILE ?? "";
let profMark = 0;
function profLine(line: string): void {
  try {
    appendFileSync(PROF, `${line}\n`);
  } catch {}
}

/** transcript rows moved per wheel notch / drag-edge tick (config `tuiScrollStep`). */
let SCROLL_STEP = 1;
/**
 * How long shutdown gets before the process exits regardless.
 *
 * Every shutdown closer is bounded individually (plugin hooks 2 s, the LSP
 * polite window 1.5 s, a tmux kill), so a healthy exit finishes in well under
 * this. Reaching it means something outside our control ignored its deadline,
 * which is exactly when the user is staring at a shell that never returned.
 */
const EXIT_BACKSTOP_MS = 5_000;
let clearKeyRef: () => void = () => {}; // set in startTui: forces full repaint
/**
 * Re-arms the frame loop — set from inside startTui, exactly like clearKeyRef.
 * The loop's period is config `tuiFrameMs`, so a live change has to rebuild the
 * timer rather than wait for the next launch.
 */
let frameArmRef: ((ms: number) => void) | null = null;

/**
 * Transcript rows per wheel notch / drag-past-edge tick (config `tuiScrollStep`,
 * default 1). Clamped 1..40 the same way the config loader clamps it, because
 * this is reachable without going through the loader.
 */
export function setTuiScrollStep(n: number): void {
  SCROLL_STEP = Math.max(1, Math.min(40, Math.floor(n)));
  setPickerWheelStep(n); // pickers (/settings, /model, /sessions) scroll the same amount
}

export function setTuiScrollbar(on: boolean): void {
  if (SCROLLBAR === on) return;
  SCROLLBAR = on;
  // the track column (or its absence) must repaint immediately: wrap width
  // changes too, so every cached row is stale
  clearKeyRef();
}

/**
 * Frame interval (config `tuiFrameMs`, default 16).
 *
 * The loop coalesces dirty work once per tick, so this trades wakeups against
 * repaint latency and nothing else. Clamped 8..250 the same way config loading
 * clamps it, because this is reachable without going through the loader.
 */
export function setTuiFrameMs(ms: number): void {
  frameArmRef?.(Math.max(8, Math.min(250, Math.floor(ms))));
}

// Live palette: resolves against the active theme on every access, so a
// `/theme` switch repaints on the next frame without a restart.
const C = liveTheme<keyof Theme>();
/**
 * The input dock's prompt prefix. ONE glyph for every mode: the wizard owns the
 * same box as an ordinary prompt, so it must not swap the arrow to something
 * else — a different glyph reads as a different control. Mode is carried by
 * color (`prompt` / `cmd` / `shell` / `wizard`), never by the character.
 */
const DOCK_PROMPT = "❯";
const SPIN = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
/**
 * Spinner frame set for the current theme. Braille dots by default; a theme's
 * `spinner` slot swaps in a custom glyph run (ASCII `-\|/`, etc.). Resolved per
 * access so a `/theme` switch takes effect on the next tick without a restart.
 */
function spinFrames(): string[] {
  // read the array from the theme directly — the liveTheme proxy types every
  // field as string, so C.spinner would come back string-typed
  const t = theme();
  return t.spinner && t.spinner.length ? t.spinner : SPIN;
}
/**
 * In-flight tool pairs (head + body) for the current turn, mutated by tool_start /
 * tool_output / tool_end and re-stamped by the spinner tick. Module-scoped (not
 * turn-scoped) so the frame loop's tickSpinner can animate the running heads.
 */
const liveTools = new Map<string, { head: Item; body: Item; text: string }>();
/** Subagent progress lines, keyed by the delegated session's label — module
 * scoped (not per-turn) so refresh() can re-attach them across a rebuild.
 * Cleared when a turn ends (their lifetime is the delegation's run). */
const childItems = new Map<string, { item: Item; count: number; last: string }>();
/** Reply fragments pushed at tool boundaries (one per step's pre-tool text).
 * Stage 3b tracks them so the `assistant` reconcile can replace them all with
 * the single anchored node — the store holds ONE assistant row per step, so
 * the live view must not keep N fragments. Emptied when the step anchors. */
const mdFragments: Item[] = [];
/** Startup taglines; one is picked at random per launch. */
const BANNERS = [
  "agent-controlled context",
  "context is a file — edit it",
  "every keystroke accounted for",
  "full machine control, no permission theater",
  "small harness, sharp teeth",
  "the context window is yours to prune",
  "real protocols, real processes",
  "delegate deep, prune deep",
  "your terminal, your tokens",
  "a pty is a tool, not a jail",
  "undo is a first-class op",
  "the agent reads its own context budget",
  "plugins over patches",
  "one binary, no runtime tax",
  "selection, sessions, and sqlite",
  "scriptable to the bone",
];



// Minted keys start above the seq-derived range: log items take their key
// from their storage seq (seq*4+slot), so keys are STABLE across refresh()
// and the line cache never goes stale. Minted keys (welcome, ephemeral,
// streaming) live in their own high range — sessions would need 268M messages
// before the ranges could touch.
const SEQ_KEY_SPACE = 0x40000000;
let keySeq = SEQ_KEY_SPACE;
const nk = () => ++keySeq;
const seqKey = (seq: number, slot: number) => seq * 4 + slot;
/** stable empty projection for a pending session (no store to read) */
const NO_DISPLAY: DisplayNode[] = [];
/** Reserved key for the virtual chrome header (welcome / session-info). Not
 * transcript content, not stored — computed from state, prepended at
 * frameInput(). A constant just below the minted range avoids collisions. */
const CHROME_KEY = SEQ_KEY_SPACE - 1;

/**
 * Every key the virtual chrome header occupies.
 *
 * The header is TWO items, not one: the banner line at `CHROME_KEY` and the
 * detail block at `CHROME_KEY - 1` — the block that actually prints
 * `model X (Nk ctx)`. Invalidating a header therefore means invalidating this
 * whole list.
 *
 * This exists because it was spelled out by hand at two call sites and one of
 * them listed only the first key. After a `/model` switch the banner
 * re-rendered and the model/context line under it stayed frozen at the
 * pre-switch value until something unrelated dirtied the screen. A single
 * exported list is a thing a test can pin; two hand-written `touch()` calls
 * that must agree are not.
 */
export function chromeKeys(): readonly number[] {
  return [CHROME_KEY, CHROME_KEY - 1];
}

type PluginRegion = {
    key: string;
    z: number;
    rect: [number, number, number, number];
    plane: Plane;
    owner: string;
  };

/**
 * Every piece of state the TUI controller owns.
 *
 * These were 61 separate `let`s inside startTui's closure. They are one record
 * because 112 of the 117 closure members read them: the closure WAS the
 * coupling, and no function could move to its own file without being handed a
 * dozen live variables.
 *
 * A field here is mutable controller state. Anything derivable belongs in a
 * `computed` instead — this record is the bottom of the dependency graph, not a
 * place to cache.
 */
interface TuiState {
  pluginRegionsRev: number;
  pluginRegions: PluginRegion[];
  W: number;
  H: number;
  items: Item[];
  streamText: string | null;
  streamSeq: number;
  buf: Ch[];
  cur: number;
  inSelAnchor: number | null;
  busy: boolean;
  frameIdx: number;
  startedAt: number;
  flashMsg: string;
  flashUntil: number;
  busyMsg: string | null;
  hintSel: number;
  stick: boolean;
  scrollTop: number;
  ac: AbortController | null;
  exiting: boolean;
  exitCode: number;
  mirrorTimer: ReturnType<typeof setInterval> | null;
  mirrorWatcher: FSWatcher | null;
  mirrorDebounce: ReturnType<typeof setTimeout> | null;
  finish: (() => void) | null;
  liveThink: Item | null;
  expandMode: boolean | null;
  lastPromptTokens: number;
  hitTotals: { id: string; prompt: number; cached: number } | null;
  remoteBusy: boolean;
  countRev: number;
  inputRowsV: ReturnType<typeof computed<number>>;
  inPaint: boolean;
  dirty: boolean;
  paintTimer: ReturnType<typeof setTimeout> | null;
  tickRef: (() => void | Promise<void>) | null;
  lastTickAt: number;
  microPending: boolean;
  inputMod: InputModule;
  press: PressState | null;
  selA: Anchor | null;
  selB: Anchor | null;
  lastMouse: { x: number; y: number; };
  overlay: Picker | null;
  sessAllDirs: boolean;
  promptHandler: ((a: Record<string, string>) => unknown) | null;
  banner: string | null;
  restoreOutputRef: (() => void) | null;
  lastPublishAt: number;
  cmdOut: string[] | null;
  paintScheduled: boolean;
  painted: Frame | null;
  /** the transcript view the painted Frame was computed from */
  paintedSource: TranscriptSource<Item> | null;
  statsCacheRev: number;
  statsCacheSegs: string[];
  lastStatsAt: number;
  statusBarCacheRev: number;
  statusBarCacheSlots: string[];
  nextCaret: { x: number; y: number } | null;
  regionsLive: boolean;
  resizing: boolean;
  paintedTheme: string;
  lastSpinAt: number;
}

/**
 * Diff-and-touch, as a pure helper so it is unit-testable without reaching into
 * startTui's closure. Given the previous and current item list, return the keys
 * whose render signature CHANGED (and so must be re-rendered). A prior node is
 * append-only — its stored content never changes — so an unchanged node keeps
 * its cached rows; only a node whose kind/text/expand/policy moved is touched.
 * This replaces the old blanket "touch every item on refresh", which made each
 * rebuild O(history) re-wrap instead of O(nodes that changed).
 *
 * `sig` maps an item to a render signature; `sigs` is the caller-held map of
 * key -> signature, mutated in place so it stays in sync across rebuilds.
 */
export async function startTui(state: HarnessState, applyConfig?: () => { warnings: string[] }): Promise<string | null> {
  const tui: TuiState = {
    pluginRegionsRev: -1,
    pluginRegions: [],
    W: 0,
    H: 0,
    items: [],
    streamText: null,
    streamSeq: -1,
    buf: [],
    cur: 0,
    inSelAnchor: null,
    busy: false,
    frameIdx: 0,
    startedAt: 0,
    flashMsg: "",
    flashUntil: 0,
    busyMsg: null,
    hintSel: 0,
    stick: true,
    scrollTop: 0,
    ac: null,
    exiting: false,
    exitCode: 0,
    mirrorTimer: null,
    mirrorWatcher: null,
    mirrorDebounce: null,
    finish: null,
    liveThink: null,
    expandMode: null,
    lastPromptTokens: 0,
    hitTotals: null,
    remoteBusy: false,
    countRev: 0,
    inputRowsV: undefined as unknown as ReturnType<typeof computed<number>>,
    inPaint: false,
    dirty: true,
    paintTimer: null,
    tickRef: null,
    lastTickAt: 0,
    microPending: false,
    inputMod: undefined as unknown as InputModule,
    press: null,
    selA: null,
    selB: null,
    lastMouse: { x: 0, y: 0 },
    overlay: null,
    sessAllDirs: false,
    promptHandler: null,
    banner: null,
    restoreOutputRef: null,
    lastPublishAt: 0,
    cmdOut: null,
    paintScheduled: false,
    painted: null,
    paintedSource: null,
    statsCacheRev: -1,
    statsCacheSegs: [],
    lastStatsAt: 0,
    statusBarCacheRev: -1,
    statusBarCacheSlots: [],
    nextCaret: null,
    regionsLive: false,
    resizing: false,
    paintedTheme: "",
    lastSpinAt: 0,
  };

  const term: Term = openTerm();
  const screen = new PushCompositor(term);
  // ---- planes: one per screen region, composited into the grid each paint ----
  // z is the stack order; a region stamps complete content into its plane and
  // composite() folds them in bottom-up. Regions no longer clear each other's
  // output — the old prev-extent wipe choreography (and its stale-paint bugs:
  // queue drain leaving black bands, multi-line submit blanks, modal-close
  // re-derives) is deleted with it.
  const P = {
    transcript: screen.createPlane("transcript", 0),
    dock: screen.createPlane("dock", 10),
    floats: screen.createPlane("floats", 20),
    overlay: screen.createPlane("overlay", 30),
    status: screen.createPlane("status", 40),
  };
  // Plugin regions: one plane per region, clipped to the rect the region
  // declares, so a plugin physically cannot paint outside it. Resolved per
  // statsRev() (the same live-swap cadence as statusBarSlots — /reload bumps
  // the stats signal), so a plugin added or removed at runtime takes effect
  // without a restart.
  
  
  
  const regionWarned = new Set<string>();
  /** one effect per plugin region, disposed when the region goes away */
  const pluginRegionEffects = new Map<string, Disposable>();

  /**
   * Materialize every plugin region as a reactive effect.
   *
   * PULL contract, the same one the five built-in regions follow: `paint` is a
   * pure function of the signals it reads, its plane is CLEARED before the
   * call, and it re-runs only when something it actually read changed. Reading
   * a plugin's `regionSignal` inside `paint` is the subscription; nothing is
   * declared.
   *
   * `p.w`/`p.h` are dependencies too — they read the size signal — so a resize
   * repaints every plugin region with no polling on the plugin's side.
   *
   * Called from the frame tick (cheap: it early-outs unless statsRev moved), so
   * a reload can never leave a region's plane un-created the way the old
   * markDirty-driven call could when its call site was removed.
   */
  function resolvePluginRegions(): PluginRegion[] {
    const rev = statsRev();
    if (tui.pluginRegionsRev === rev) return tui.pluginRegions;
    tui.pluginRegionsRev = rev;

    const wanted = new Set<string>();
    for (const p of activePlugins()) for (const name of Object.keys(p.regions ?? {})) wanted.add(`${p.name}/${name}`);
    // dispose the effects of regions that vanished this reload, before any
    // plane is dropped: a live effect on a dropped plane would paint into a
    // buffer nothing composites
    for (const [key, d] of pluginRegionEffects) {
      if (!wanted.has(key)) {
        d.dispose();
        pluginRegionEffects.delete(key);
      }
    }

    tui.pluginRegions = [];
    for (const p of activePlugins()) {
      for (const [name, r] of Object.entries(p.regions ?? {})) {
        const key = `${p.name}/${name}`;
        const plane = screen.createPlane(`plugin:${key}`, r.z);
        plane.clip = r.rect;
        tui.pluginRegions.push({ key, z: r.z, rect: r.rect, plane, owner: p.name });

        if (pluginRegionEffects.has(key)) continue; // already wired; keep its state
        const handle: TuiRegionPlane = {
          text: (x: number, y: number, str: string, style: Style) => void plane.text(x, y, str, screen.sgr(style)),
          fillRow: (y: number, x0: number, x1: number, style: Style) => plane.fillRow(y, x0, x1, screen.sgr(style)),
          restyle: (y: number, x0: number, x1: number, bg: string) => plane.restyle(y, x0, x1, bg),
          // GETTERS that READ the size signal: a plugin laying out against `p.w`
          // both learns the live width and subscribes to resizes. Copying the
          // number here would freeze the width at registration — the bug that
          // left a widened terminal with a panel stranded mid-screen.
          get w() { sizeV(); return tui.W; },
          get h() { sizeV(); return tui.H; },
          // The transcript's usable width. `tui.painted.contentWidth` is already
          // "W, or W-2 when the scrollbar strip shows" — computed by the same
          // two-pass decision that decides whether the strip appears at all, so
          // a plugin cannot disagree with it. Reading paintedV subscribes the
          // region to transcript growth, which is what makes the strip appear.
          get contentW() { paintedV(); sizeV(); return tui.painted?.contentWidth ?? tui.W; },
          // Where the input dock starts. The dock's height is not a constant (it
          // grows as the input wraps) and the queue stack above it grows with
          // pending messages, so a panel anchored to `h - 1 - boxH` slides under
          // the input box the moment the user types a second line. dockTopY()
          // is the same function the mouse hit-tests use, so a panel anchored to
          // it cannot disagree with the pixels.
          get dockTop() { paintedV(); sizeV(); bufV(); return dockTopY(); },
          // The live theme. `theme()` reads the same current palette the built-in
          // regions paint with, so a panel follows /theme instead of looking
          // foreign. themeV subscribes the region to the switch.
          get theme() { themeV(); return theme(); },
          // Which session this frame shows, so a region can seed itself from
          // history (foxHost.sessions.messages) instead of starting blank.
          // Reads `sessionV` so a session switch repaints the region: reading
          // `state.sessionId` directly subscribed to nothing.
          get sessionId() { sessionV(); return state.sessionId || null; },
          wrap: (text: string, width: number, opts?: TuiWrapOptions) => wrapText(text, width, opts),
        };
        pluginRegionEffects.set(
          key,
          effect(
            () => {
              // A plugin that lays out against the screen size must repaint on a
              // resize even if it never touches p.w — `paint` receives fixed
              // coordinates in plenty of regions. One dependency read here covers
              // every plugin without asking each to remember.
              sizeV();
              if (!tui.regionsLive) return; // wiring only, until the first frame
              plane.clear(); // PULL: paint must draw the WHOLE region, not a delta
              tui.inPaint = true;
              try {
                r.paint?.(handle);
              } catch (e) {
                if (!regionWarned.has(key)) {
                  regionWarned.add(key);
                  push("error", `region '${key}' (${p.name}) paint threw: ${(e as Error)?.message ?? e}`, { ephemeral: true });
                }
              } finally {
                tui.inPaint = false;
              }
            },
            { label: `plugin:${key}` },
          ),
        );
      }
    }
    // drop planes whose region vanished this reload
    const live = new Set(tui.pluginRegions.map((r) => `plugin:${r.key}`));
    for (const name of screen.planeNames()) if (name.startsWith("plugin:") && !live.has(name)) screen.dropPlane(name);
    return tui.pluginRegions;
  }
  
  

  // ---- state ----
  
  
  /**
   * The seq the in-flight streaming tail WILL get once its assistant node is
   * appended — predicted as last-persisted-seq + 1 (appendMessage assigns
   * MAX(seq)+1). Lets the streaming tail show its [N] marker live, matching the
   * settled item it becomes. -1 = not streaming / no prediction.
   */
  
  /**
   * Whether the current step's assistant marker has been spent.
   *
   * A reply is flushed into a SEPARATE md item at every tool boundary, so one
   * step can produce several fragments. The store holds ONE assistant node per
   * step, so the live view must too: the first fragment wears the chip, later
   * fragments of the same step are continuations (no chip). Without this every
   * fragment wore the same [N] — the 'repeated marker' report — and the chips
   * collapsed to one only when refresh() rebuilt from the store at end of turn.
   */
   // input buffer; lit chars are literal newlines
   // cursor index into buf
  /** The anchored end of an input selection; the caret is the moving end. */
  
  /** Max visual rows the input dock flexes to before scrolling. */
  const INPUT_MAX_ROWS = 8;
  
  
  
  
  
  /** last-seen running tool name for the busy label ("thinking — exec") */
  
  
  
  
  
  // exit is cooperative: gracefulExit resolves run()'s promise so startTui
  // returns normally and the caller can clean up tools
  
  
  /** the read-only viewer's live-status poll (created in run(), cleared here) */
  
  
  const queued: { raw: string; lit: boolean }[] = [];
  /**
   * The think item the current reasoning stream is writing into, or null.
   *
   * Reasoning deltas have no step id, so without this they merged into
   * whatever think item happened to be last — including one from before a
   * tool ran, or a collapsed one replayed from a previous turn. The seal
   * breaks exactly where a step breaks: any tool event or steered line clears
   * it, so thinking between tool calls always starts its own visible block.
   */
  
  const expandedRefs = new Set<number>(); // think nodes expanded across refreshes
  /**
   * Persistent expand mode from ctrl+t: true = "unfold all" (new thinking and
   * tool results arrive expanded), false = "fold all" (they arrive collapsed),
   * null = untouched defaults. Without this, ctrl+t only mutated the items
   * that existed at press time — fold-all, then every new tool body expanded
   * itself again and unfold-all left new thinking collapsed, so the toggle
   * appeared to keep losing.
   */
  
  // provider-reported usage for the CURRENT turn's last step (real numbers,
  // not estimates) — the only token figure the status bar is willing to show
  
  /**
   * Session-cumulative cache hit for the status bar, held in memory so a frame
   * costs no query. Seeded from the sessions *index* row (a primary-key lookup
   * — it never opens the session file) the first time a status is stamped for
   * this session; invalidated rather than incremented when a call lands, so the
   * next stamp reads the total `recordUsage` has already written instead of
   * guessing whether it has.
   */
  
  function cacheHit(): { prompt: number; cached: number } {
    if (!state.sessionId) return { prompt: 0, cached: 0 };
    if (!tui.hitTotals || tui.hitTotals.id !== state.sessionId) {
      const row = getSession(state.sessionId);
      tui.hitTotals = { id: state.sessionId, prompt: row?.prompt_tokens ?? 0, cached: row?.cached_tokens ?? 0 };
    }
    return tui.hitTotals;
  }
  /** a read-only viewer's mirror of the owner's live status (see the poll in
   *  run()); local `busy` stays false so the viewer can still type/queue */
  
  /** what the status bar + spinner + title treat as "a turn is running" — the
   *  owner's own turn locally, or the mirrored owner turn in a viewer */
  const displayBusy = () => tui.busy || tui.remoteBusy;

  const revs = new Map<number, number>();
  /**
   * Bumped whenever any item's rendered ROW COUNT could change, which is the
   * validity key for layout's pass-1 memo (`FrameInput.countCache`).
   *
   * Both write paths feed it: `touch()` marks one item re-rendered, and
   * `bumpItems()` marks the list reshaped. Everything that can move a row count
   * goes through one of the two — an append, a reconcile, an expand/collapse, a
   * ctx op, a session rebuild. Theme and highlight deliberately do NOT bump it:
   * they recolour rows without changing how many there are, and that is exactly
   * why a streamed token (which bumps neither) can reuse the counts.
   */
  
  /** per-width pass-1 memo; see FrameInput.countCache */
  const countCache = new Map<number, CountEntry>();
  const touch = (k: number) => {
    revs.set(k, (revs.get(k) ?? 0) + 1);
    tui.countRev++;
  };

  // ---- reactive state ----
  //
  // Version counters, not the data itself. A region subscribes to the counters
  // it reads and nothing else, so a change nobody displays costs nothing, and a
  // keystroke cannot trigger the transcript's O(session) derive.
  //
  // The counters are deliberately coarse (one per state slice). Per-ITEM
  // signals would be the textbook shape, but `lineCache` already memoizes
  // rendered rows per item key, so a signal per item would add a closure and a
  // Set per node — tens of thousands of allocations on a long session — to
  // duplicate work that is already cached.
  const itemsV = counter("items");
  const streamV = counter("stream");
  const scrollV = counter("scroll");
  const sizeV = signal({ w: 0, h: 0 }, { label: "size", equals: (a, b) => a.w === b.w && a.h === b.h });
  const scrollbarV = signal(true, { label: "scrollbar" });
  const themeV = signal("", { label: "theme" });
  /**
   * The current session id, as a SIGNAL.
   *
   * `state.sessionId` is a plain variable, so a getter that read it subscribed
   * to nothing: a plugin region rendering per-session data never repainted when
   * the user switched sessions, and kept showing the previous session's state
   * until some unrelated signal happened to fire. Anything that must react to a
   * session switch reads this instead.
   */
  const sessionV = signal<string | null>(null, { label: "session" });
  const highlightV = signal(0, { label: "highlight" });
  const statsV = counter("stats");
  const busyV = signal(false, { label: "busy" });
  const remoteBusyV = signal(false, { label: "remoteBusy" });
  const flashV = counter("flash");
  const cmdOutV = counter("cmdOut");
  const hintSelV = counter("hintSel");
  /** bumps whenever the input buffer, caret or selection changes */
  const bufV = counter("buf");
  /** bumps when an overlay (picker) opens, closes, or its selection moves */
  const overlayV = counter("overlay");
  /** bumps when the wizard's prompt/step advances */
  const promptV = counter("prompt");
  /** bumps when `painted` is replaced — hit-tests and float anchoring read it */
  const paintedV = counter("painted");

  /** Mark the transcript's item list as changed. */
  const bumpItems = () => {
    tui.countRev++;
    itemsV.bump();
  };
  /** Mark the streaming tail as changed. */
  const bumpStream = () => streamV.bump();
  /** Mark the input dock's content/caret as changed. */
  const bumpBuf = () => bufV.bump();
  /**
   * How many visual rows the input currently wraps to.
   *
   * The ONE piece of dock state the transcript frame legitimately depends on: a
   * taller input box shrinks the viewport. Keying the frame on `bufV` directly
   * would make every keystroke re-derive it, and that derive calls `countRows`,
   * which walks the whole session.
   *
   * As a computed with value equality, typing inside an already-wrapped line
   * recomputes this (a cached layout read), gets the same row count, and STOPS.
   * The expensive frame never runs. That is O(1) instead of O(session) per
   * keystroke — the whole point of this rewrite.
   */
  
  const itemSigs = new Map<number, string>();
  const itemSig = (it: Item): string => `${it.kind}|${it.text}|${it.expanded ? 1 : 0}|${it.mdBody ? 1 : 0}|${it.detail ?? ""}`;
  /**
   * True while a region paint is running. The stray-output swallow invalidates
   * the row-hash diff so the next flush repaints over a scribble — but a plugin
   * that writes to stdout on every paint would re-arm the loop from inside a
   * paint and spin. Inside a paint, the invalidation alone is enough.
   */
  
  /**
   * PUSH model: every state mutation calls markDirty (or a direct push*). The
   * push fans out to ALL region restampers — each is async + coalesced, so a
   * burst of dirty events collapses to one restamp per region, and the region
   * re-derives from CURRENT state (no signatures, no diff-and-decide). Each
   * push composites eagerly so the GRID is always ready; the frame tick only
   * diffs the grid against the last frame and flushes changed rows.
   *
   * The tick does NOT composite — the push already did. (composite() early-outs
   * on zero dirty rows, so a stray forceRepaintAll from the output quarantine
   * is the only path that re-runs it inside the tick.)
   *
   * The short-interval scheduler is the burst coalescer: N dirty events inside
   * the window produce ONE flush at the final offset. setInterval remains for
   * spinner pacing and as a missed-event safety net.
   */
   // set on every push; cleared by the tick after flush
  
  
  
  const BURST_MS = 8;
  const IDLE_MS = 24;
  
  const schedulePaint = (ms = BURST_MS) => {
    if (tui.paintTimer || tui.microPending) return;
    if (performance.now() - tui.lastTickAt >= IDLE_MS) {
      tui.microPending = true;
      queueMicrotask(() => {
        tui.microPending = false;
        if (tui.exiting) return;
        tui.tickRef?.();
      });
      return;
    }
    tui.paintTimer = setTimeout(() => {
      tui.paintTimer = null;
      if (tui.exiting) return;
      tui.tickRef?.();
    }, ms);
    tui.paintTimer.unref?.();
  };
  /**
   * Targeted invalidation.
   *
   * Replaces `markDirty()`, which pushed all five regions for any change at any
   * of its 61 call sites. Each region's paint is now an `effect` that subscribes
   * only to the signals it reads, so naming the slice here is what decides who
   * repaints. `bumpX` writes one version counter; an effect that never read it
   * never runs.
   *
   * `bumpAll` exists for the genuinely-everything cases — resize, theme switch,
   * forced repaint — and for any call site whose ownership is not obvious. It is
   * correct but coarse, so it should shrink over time, not grow.
   */
  const bumpAll = () => {
    // Goes through countRev as well: `bumpAll` is the coarse path (resize,
    // theme, forced repaint) and a caller that reaches it may well have changed
    // an item's row count without touching the list — a theme switch does not,
    // but a resize does, and the cache must not outlive either.
    tui.countRev++;
    itemsV.bump();
    streamV.bump();
    scrollV.bump();
    sizeV({ w: tui.W, h: tui.H });
    scrollbarV(SCROLLBAR);
    themeV(themeName());
    highlightV(highlightVersion());
    statsV.bump();
    busyV(displayBusy());
    remoteBusyV(tui.remoteBusy);
    flashV.bump();
    cmdOutV.bump();
    hintSelV.bump();
    bufV.bump();
    overlayV.bump();
    promptV.bump();
  };
  const bumpScroll = () => scrollV.bump();
  const bumpStats = () => statsV.bump();
  const bumpFlash = () => flashV.bump();
  const bumpCmdOut = () => cmdOutV.bump();
  const bumpHintSel = () => hintSelV.bump();
  const bumpOverlay = () => overlayV.bump();
  const bumpBusy = () => { busyV(displayBusy()); remoteBusyV(tui.remoteBusy); };
  /**
   * The queue/steering stack changed shape.
   *
   * That stack shrinks the transcript viewport (`pendingCount` -> `queueH`), so
   * the transcript must re-derive. It subscribes to `cmdOutV` already — the
   * queue box is a floats concern, and this counter was the only thing that
   * happened to be in both lists — so bumping it here is the fix, not a new
   * signal.
   *
   * The bug this closes: `steer()` (ctrl+s) changed the stack and bumped only
   * `flashV`, which the transcript does not read, so the bottom rows kept the
   * old height until an unrelated event repainted them. `push`/`drainQueue` were
   * covered by accident because they call `bumpCmdOut()` directly.
   */
  const bumpQueue = () => cmdOutV.bump();


  // The scheduler: the reactive core asks for a flush, and the existing
  // frame-slot logic decides when. Without this the core would fall back to a
  // microtask, which repaints outside the frame budget.
  //
  // It must mark the frame dirty, not merely arm a timer: `frameTick`
  // early-returns on `!dirty`, so a signal write that only armed a timer would
  // queue effects that the tick then refuses to drain — the panel would update
  // one frame late, or never if nothing else dirtied the screen.
  setScheduler(() => {
    tui.dirty = true;
    schedulePaint();
  });

  // The input module owns the buffer/caret math (input.ts). It is functional —
  // pure over the args it is given — so these closures bridge it to the app's
  // mutable buf/cur/inSelAnchor state and keep the ~30 call sites unchanged.
  // dockGeom is deferred: it is declared below (hoisted) and reads `painted`,
  // which is null until the first frame; the module only calls it on a hit-test.
  
  {
    const dockGeomRef: () => { layout: InputLayout; caret: { visRow: number; colW: number }; shownCount: number; firstShown: number; inputTop: number } = dockGeom;
    tui.inputMod = createInputModule({
      display: () => tui.buf.map((c) => c.c).join(""),
      isSecret: () => { const st = getPrompt()?.steps[getPrompt()!.idx]; return !!st?.secret; },
      width: () => tui.W,
      markDirty: bumpBuf,
      dockGeom: () => dockGeomRef(),
    });
    // The dock's wrapped row count, and the ONLY dock state the transcript frame
    // legitimately depends on (a taller input box shrinks the viewport).
    //
    // It reads `bufV` to subscribe, then returns a NUMBER with value equality:
    // typing inside an already-wrapped line recomputes this cheaply, gets the
    // same count, and the computed stops — so the O(session) frame derive never
    // runs on a keystroke. Reading `bufV` in the frame effect directly would
    // re-derive the whole transcript on every character.
    tui.inputRowsV = computed(() => {
      // All three inputs, or the count goes stale: the buffer (text changed),
      // the width (a resize re-wraps the same text to a different row count),
      // and the prompt (a secret step masks the buffer to bullets, which wraps
      // differently from the plain text). A missing dependency here shows up as
      // a viewport that is one row wrong after a resize — the transcript's
      // height would not track the dock.
      bufV();
      sizeV();
      promptV();
      return tui.inputMod.inputLayout().rows.length;
    }, { label: "inputRows" });
  }
  function deleteInSel(): boolean {
    const r = tui.inputMod.deleteInSel(tui.buf, tui.cur, tui.inSelAnchor);
    if (!r.did) return false;
    tui.buf = r.buf;
    tui.cur = r.cur;
    tui.inSelAnchor = r.anchor;
    return true;
  }
  /**
   * Move the caret a visual row up or down, repainting the dock.
   *
   * The bump belongs HERE, in the one function every caller shares, not at each
   * call site. It used to be at neither: `up`/`down` (line ~2777), the wheel's
   * vertical-caret path and ctrl+pageup/pagedown all called this and returned,
   * so the caret moved through the buffer while the screen kept the old
   * position — the arrow keys looked dead on a wrapped multi-line draft.
   * `deleteInSel`/`moveCaret*` below return a value their callers act on, but
   * these three do not, which is exactly how the missing bump stayed invisible.
   */
  function moveCaretVertical(dir: -1 | 1, extend: boolean) {
    const r = tui.inputMod.moveCaretVertical(dir, extend, tui.cur, tui.inSelAnchor);
    if (r.cur === tui.cur && r.anchor === tui.inSelAnchor) return; // no movement, no repaint
    tui.cur = r.cur;
    tui.inSelAnchor = r.anchor;
    bumpBuf();
  }

  // ---- mouse / selection state ----
  /**
   * A press is only a click once the button comes back up in the same place.
   *
   * `?1000h` alone reported presses and nothing else, so the thinking box
   * toggled on button-down — it "collapsed on first touch, not loosen touch",
   * and any attempt to drag across it flipped it instead of selecting. Holding
   * the press here and acting on release fixes both halves: the toggle happens
   * on release, and a release somewhere else is a drag, which never toggles.
   */
  
  
  
  /** last pointer position seen (any button/wheel event) — keyboard page keys,
   *  which carry no position of their own, route by where the pointer sits */
  
  /** multi-click tracking: same spot inside the window extends the streak */
  const clickStreak = { x: -1, y: -1, at: 0, count: 0 };

  /**
   * The session overlay, or null when there is no modal up.
   *
   * This is the TUI's only modal: while it is set, `onKey` hands every keystroke
   * to it before the input buffer sees anything, and `paint` draws it over the
   * transcript. Nothing else in the app has to know it exists — the transcript,
   * the turn loop and a streaming response all keep running underneath, which is
   * deliberate: opening the list mid-turn must not interrupt the turn.
   */
  
   // session overlay scope: this directory vs everywhere

  /**
   * The active question wizard, or null.
   *
   * One hosting implementation for every consumer: slash commands return a
   * `PromptRequest` (see commands.ts) and plugin tools await the `UiBridge`
   * (see core/ui.ts); both land here as title + steps + a `done` callback.
   * While a prompt is set the input dock is the answer field — the step label
   * replaces the `❯` prefix, selects draw their option list where the command
   * hints would float, and `secret` steps paint bullets. The turn loop keeps
   * running underneath: a tool awaiting `ui.select` is just one more pending
   * promise, and escape resolving it with `undefined` is how the user says no.
   */
  /**
   * The question wizard's live state is owned by ./wizard.ts; app.ts hosts the
   * module (injects the closures it needs over this scope) and reads the state
   * back through getPrompt(). While a wizard is active the input dock is its
   * answer field — the step label replaces the `❯` prefix, selects draw their
   * option list where the command hints would float, and `secret` steps paint
   * bullets. One hosting implementation for both consumers: slash commands
   * (a PromptRequest, see commands.ts) and plugin tools (the UiBridge, see
   * core/ui.ts).
   */
  const wizard: Wizard = createWizard({
    getBuf: () => ({ buf: tui.buf, cur: tui.cur, inputRev: tui.inputMod.rev() }),
    setBuf: (b, c) => {
      tui.buf = b as Ch[];
      tui.cur = c;
      tui.inputMod.bumpRev();
    },
    chsSet: (...a) => chsSet(...a),
    display: (...a) => display(...a),
    insertText: (...a) => insertText(...a),
    width: () => tui.W,
    dockTop: () => dockFloats().top,
    scrollStep: () => SCROLL_STEP,
    wrapText: (s: string, cols: number) => wrapProse(s, cols),
    flash: (...a) => flash(...a),
    markDirty: bumpBuf,
    run: (answers) => runPromptHandler(answers),
    reportError: (...a) => reportError(...a),
  });
  /** The command's run handler, captured when startPrompt opens the wizard. */
  
  function runPromptHandler(answers: Record<string, string>): unknown {
    const h = tui.promptHandler;
    tui.promptHandler = null;
    return h ? h(answers) : undefined;
  }
  const hasSel = () => tui.selA !== null && tui.selB !== null && !(tui.selA.row === tui.selB.row && tui.selA.col === tui.selB.col);
  function clearSel() {
    if (tui.selA || tui.selB) {
      tui.selA = null;
      tui.selB = null;
      // a selection only restyles transcript cells — it cannot change what the
      // transcript contains, so this is a scroll-region repaint, not an items
      // change, and must not invalidate the O(session) frame derive
      bumpScroll();
    }
  }

  // ---- item mutations ----
  function push(kind: ItemKind, text: string, opts?: { ref?: number; seq?: number; expanded?: boolean; ephemeral?: boolean; toolResult?: boolean; detail?: string; welcome?: boolean; mdBody?: boolean; markerCont?: boolean }) {
    const it: Item = { k: nk(), kind, text, ref: opts?.ref, seq: opts?.seq, expanded: opts?.expanded, ephemeral: opts?.ephemeral, toolResult: opts?.toolResult, detail: opts?.detail, welcome: opts?.welcome, mdBody: opts?.mdBody, markerCont: opts?.markerCont };
    tui.items.push(it);
    touch(it.k);
    bumpItems();
    return it;
  }
  function appendToLastThink(delta: string) {
    // Sealed by tool boundaries: thinking belongs to the step that produced
    // it, so a new stream never merges into a think item from before a tool
    // ran (or from a previous turn's replayed transcript). liveThink is that
    // seal — set on creation, cleared by any tool/steer event (see runAgent).
    if (tui.liveThink) {
      tui.liveThink.text += delta;
      touch(tui.liveThink.k);
    } else {
      tui.liveThink = push("think", delta, { expanded: tui.expandMode ?? false });
      // a new think block will persist BEFORE the streaming text (turn.ts appends
      // reasoning first), so the reply's seq is one higher than predicted — bump it
      if (tui.streamSeq > 0) tui.streamSeq++;
    }
    bumpItems();
  }

  /**
   * Settled history as a lazy source. One slot per visible display node — one
   * for user/think/assistant, head+body for a tool result — materialized only
   * when layout counts or renders that slot. Nothing here hydrates the history.
   *
   * Expansion arrives as a getter: the config cap can change under /reload, and
   * a snapshot would freeze the cap the transcript was constructed with.
   */
  const displayNodes = (): DisplayNode[] => (state.sessionId ? projectDisplay(state.sessionId) : NO_DISPLAY);

  // The row the transcript renders. Tool bodies return the FULL stored row on
  // purpose — truncation is a model-facing presentation (context/truncate.ts)
  // and the reader is entitled to the whole output. Every other role returns
  // its PROJECTED content (see replacedContent), so a compaction summary or a
  // ctx edit shows instead of the node's original words.
  function displayRow(seq: number): MessageRow | null {
    if (!state.sessionId) return null;
    const raw = getMessage(state.sessionId, seq);
    if (!raw || raw.role === "tool") return raw;
    const repl = replacedContent(state.sessionId).get(seq);
    return repl !== undefined && repl !== raw.content ? { ...raw, content: repl } : raw;
  }
  const transcript = new VirtualTranscript(
    {
      key: seqKey,
      expanded: (seq) => expandedRefs.has(seq),
      get keptChars() {
        return KEPT_TOOL_CHARS;
      },
      summarize: (name, args) => `${name}${argsSummary(args)}`,
      row: (seq) => displayRow(seq),
      // buildRows must be the FRESH builder, not the rev-keyed itemRows memo:
      // the transcript caches these rows under its OWN count signature, so a
      // stale itemRows hit filed under a fresh signature would re-introduce the
      // count/render tear (blank bottom). Fresh build + signature cache = the
      // rendered rows are always the ones the count pass measured.
      buildRows: (it, w) => buildItemRows(it, w),
      countRows: (it, w) => countItemTransient(it, w),
    },
    displayNodes,
  );

  function refresh() {
    const prev = tui.items;
    // Re-attach the genuinely LIVE items by reference — the in-flight think
    // block, running tool pairs, subagent lines. The settled transcript is now
    // virtual: `transcript.refresh()` owns it, so the overlay list keeps only
    // these live references (and any reconciled stand-in, which leaves the
    // overlay as soon as the settled source knows its key).
    const liveRefs = new Set<Item>();
    if (tui.liveThink) liveRefs.add(tui.liveThink);
    for (const [, live] of liveTools) {
      liveRefs.add(live.head);
      liveRefs.add(live.body);
    }
    for (const [, child] of childItems) liveRefs.add(child.item);
    transcript.refresh();
    // A settled slot whose metadata signature changed re-materializes, but the
    // row memo is keyed by per-item revision. Hand its keys to `touch` so a
    // render can never reuse rows the old node produced.
    for (const k of transcript.takeInvalidatedKeys()) touch(k);
    tui.items = prev.filter((it) => liveRefs.has(it));
    // Sweep cache entries no live row and no settled slot owns. A settled key is
    // answered from the slot index — no materialization.
    const live = new Set(tui.items.map((i) => i.k));
    for (const k of chromeKeys()) live.add(k);
    for (const k of lineCache.keys()) if (!live.has(k) && !transcript.hasKey(k)) lineCache.delete(k);
    // `revs` needs the same sweep. Every minted item (a notice on each session
    // switch, a warning, each streaming md fragment) takes a NEW key from a
    // monotonically increasing counter, and nothing ever deleted from this
    // map — so a TUI left open for days accumulated one permanent entry per
    // item it had ever minted.
    for (const k of revs.keys()) if (!live.has(k) && !transcript.hasKey(k)) revs.delete(k);
    // Diff-and-touch: bump the revision ONLY of overlay items whose render
    // signature changed. Settled nodes are append-only; the virtual source's own
    // signature check drops a materialized item only when its metadata moved.
    for (const k of diffTouchKeys(prev, tui.items, (i) => i.k, itemSig, itemSigs)) touch(k);
    // the rebuild drops any chrome header lifetime — it re-derives from state
    bumpItems();
    bumpStats();
  }

  /**
   * Force a re-render of the items a context op touched. A ctx delete/replace
   * changes what a node shows (hidden, or new content), so its cached rows are
   * stale even though the underlying message row is append-only — the VIEW
   * changed. Callers that know a set of seqs changed (ctx ops, compaction)
   * touchSeq() then refresh(), so only those nodes re-render, not the history.
   */
  function touchSeq(seq: number): void {
    // a seq maps to up to 4 slots (seq*4+slot); a tool node has a head (1) and
    // body (2). Touch every slot the seq could own so the pair re-renders.
    for (let slot = 0; slot < 4; slot++) {
      const k = seqKey(seq, slot);
      if (itemSigs.has(k) || transcript.hasKey(k)) {
        touch(k);
        itemSigs.delete(k); // force the sig to mismatch on next refresh -> re-render
      }
    }
  }

  /**
   * One stored row -> the items it renders as. The mapping itself lives in
   * src/view/model.ts, shared with every other front end (the gateway and ACP
   * each grew their own copy of this join). What stays here is only the TUI's
   * answer to the model's three host questions: how to mint a cache key, which
   * seqs are expanded, and the configured body cap.
   */
  function nodeToItems(m: MessageRow, cm: CallMaps, hidden?: boolean, modelTruncated?: boolean): Item[] {
    return buildNodeItems(m, cm, { key: seqKey, expanded: (seq) => expandedRefs.has(seq), keptChars: KEPT_TOOL_CHARS }, hidden, modelTruncated);
  }

  /**
   * Reconcile ONE settled store row into the live view — the single place the
   * converge sites (think / md / tool_end) swap their live/fragment stand-ins
   * for the anchored items nodeToItems builds. `replace` holds the items being
   * replaced (the live think, the md fragments, the live tool pair); the
   * anchored items land at the first replaced item's position. The store row
   * is fetched by `seq`; null (read failure) leaves the caller's fallback in
   * place. Returns the anchored items, or null if the row was unreadable.
   */
  function reconcileNode(seq: number, callMaps: { label: Map<string, string>; raw: Map<string, string>; name: Map<string, string> }, replace: Item[]): Item[] | null {
    if (!state.sessionId) return null;
    const row = getMessage(state.sessionId, seq);
    if (!row) return null;
    const anchored = nodeToItems(row, callMaps);
    const at = replace.length ? tui.items.indexOf(replace[0]) : -1;
    tui.items = tui.items.filter((i) => !replace.includes(i));
    if (at >= 0) tui.items.splice(at, 0, ...anchored);
    else tui.items.push(...anchored);
    for (const it of anchored) touch(it.k);
    // This REWRITES the transcript's item list (fragments out, the anchored
    // settled node in) but `touch` only bumps countRev — it does not signal the
    // transcript region. Without an itemsV bump the settle (a reply landing, a
    // tool result swapping in for its live pair, a think block sealing) left
    // the plane showing the pre-settle frame until some unrelated event bumped,
    // which read as "the transcript went missing / went blank until I clicked
    // the scrollbar" (the click's bumpAll forced the re-derive the settle owed).
    bumpItems();
    return anchored;
  }

  /**
   * The untruncated body of a tool result, read straight from SQLite.
   *
   * The transcript's `text` is memory-guarded (`keepTail`) and the MODEL may be
   * reading a presentation excerpt, but the stored row is the ground truth the
   * user is entitled to inspect. Expanding a cut body backfills from here, so
   * "expand" always means "show me everything that was returned".
   */
  function fullBody(seq: number): string | null {
    if (!state.sessionId) return null;
    const row = getMessage(state.sessionId, seq);
    return row?.content ?? null;
  }

  // ---- dispatch ----
  async function runShell(cmd: string) {
    setBusy(true);
    push("toolhead", `$ ${cmd}`);
    try {
      // detached + group kill, same as the exec tool: proc.kill(9) leaves
      // grandchildren (pipelines, background jobs) running
      const proc = Bun.spawn([shellPath(), "-c", cmd], {
        cwd: state.cwd,
        stdout: "pipe",
        stderr: "pipe",
        stdin: "ignore",
        detached: true,
        env: childEnv(),
      });
      const kill: { cancel: (() => void) | null } = { cancel: null };
      const timer = setTimeout(() => {
        kill.cancel = killTree(proc.pid);
      }, 120_000);
      const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
      clearTimeout(timer);
      const code = await proc.exited;
      kill.cancel?.();
      const merged = (out + (err ? (out ? "\n[stderr]\n" : "") + err : "")).trimEnd() || "(no output)";
      push("info", `${merged}\nexit ${code}`);
    } catch (e) {
      push("error", `shell error: ${(e as Error).message}`);
    } finally {
      // must be in a finally: a throw before this left busy=true forever, so
      // the spinner span and every later submit queued instead of running
      setBusy(false);
      drainQueue();
    }
  }

  /** Apply a command result's effects — shared by runSlash and wizard `run`s. */
  function applyResult(res: CommandResultLike | null) {
    if (!res) return;
    // short command output floats above the dock and dies on the next key —
    // it never pushes the transcript up (/todo, /usage, switch confirmations)
    if (res.output) setCmdOut(res.output);
    // prompt-template commands (/init) ARE a turn: sent literally (never
    // re-interpreted as !shell or /slash), queued when a turn is running —
    // the same lane a user's typed message takes mid-turn
    if (res.submit) {
      if (tui.busy) {
        queued.push({ raw: res.submit, lit: true });
        bumpCmdOut();
      } else {
        void sendToAgent(res.submit);
      }
      return; // a submitting command has no other effect to apply
    }
    if (res.newSessionId) switchSession(res.newSessionId);
    if (res.welcome) {
      // /new re-points at a fresh session — the virtual chrome header
      // (chromeItem) re-renders from state (new model/cwd), so just bump its
      // revision; no welcome items to push.
      applyRuntimeConfig();
      for (const k of chromeKeys()) touch(k);
    }
    const doReload = () => {
      void (async () => {
        // ORDER MATTERS. The plugin set comes FROM the config file, so the
        // config must be re-read (`applyRuntimeConfig` installs the new
        // `state.config`) before plugins are loaded against it. The old version
        // cleared the plugin cache and then reloaded config, which meant any
        // new `plugins = [...]` entry was read by nobody until a turn ran.
        applyRuntimeConfig();
        try {
          // Rebuild the ACTIVE list. `reloadPlugins()` alone only clears the
          // loader's cache: `activePlugins()` keeps returning the array built at
          // boot, so a plugin added to config never reached slash dispatch,
          // regions or status segments — `/reload` reported success while the
          // new command stayed "unknown command" until the next turn's
          // `buildRegistry`. Syncing the active set here is what makes /reload
          // mean what it says.
          const { reloadPlugins, loadPlugins, setActivePlugins } = await import("../plugins/load.ts");
          reloadPlugins();
          const { bundledPlugins, bundledDisabled: isBundledOff } = await import("../plugins/bundled.ts");
          const { effectiveConfigPath } = await import("../core/config.ts");
          const { dirname } = await import("node:path");
          const disabled = state.config?.disabledPlugins ?? [];
          const cfgPath = effectiveConfigPath(state.configPath);
          const loaded = await loadPlugins(state.config?.plugins ?? [], dirname(cfgPath), disabled);
          setActivePlugins([
            ...bundledPlugins().filter((p) => !isBundledOff(p.name, disabled)),
            ...loaded.plugins,
          ]);
          // Plugin THEMES are registered only from `buildRegistry`, so a theme
          // added by a reloaded plugin was not selectable until a turn ran.
          const { registerThemes } = await import("./themes.ts");
          for (const p of activePlugins()) if (p.themes) registerThemes(p.themes);
          // Same for plugin-provided PROVIDERS: `registerPluginProviders` is what
          // makes `provider = "<plugin name>"` resolve, and it only ran from
          // buildRegistry. A plugin that adds a provider was invisible to /model
          // and to the login wizard until the next turn.
          const { registerPluginProviders } = await import("../tools/index.ts");
          registerPluginProviders(activePlugins());
          // `disabledPlugins` also switches bundled PROVIDERS off, and that
          // state is only recomputed by buildRegistry. Without this,
          // `/plugins off anthropic` reported success while `/model` still
          // offered and resolved anthropic until the next turn.
          const { BUNDLED_PROVIDER_PLUGIN_NAMES } = await import("../providers/bundled.ts");
          const { setDisabledBundledProviders } = await import("../providers/index.ts");
          setDisabledBundledProviders(
            BUNDLED_PROVIDER_PLUGIN_NAMES.filter((n) => isBundledOff(n, disabled)).map((n) => n.replace(/^bundled:/, "")),
          );
          // The configured theme may name a theme a plugin registered ABOVE
          // (applyRuntimeConfig ran before that, so its setTheme silently
          // failed). Retry now that every theme is registered.
          const wantTheme = state.config?.theme ?? "default";
          if (wantTheme !== themeName()) setTheme(wantTheme);
          // And MCP: ask the shared pool daemon to reload itself when a NEW
          // binary is on disk (it no-ops on an unchanged build id, so this is
          // cheap) and warm it for the new config. Without the reload a pool
          // daemon started before a rebuild keeps executing the old code until
          // it idle-exits, which is the stale-daemon bug this exists to fix.
          void import("../mcp/pool.ts")
            .then(async (m) => {
              await m.poolReload().catch(() => false);
              // poolTools, not warmPool: it SENDS the declaration, so a server
              // removed from config is pruned now instead of at the next turn
              // (which may be hours later), and it warms what remains.
              if (state.config?.mcpSharedPool !== false) {
                await m.poolTools(state.config?.mcpServers ?? {}).catch(() => null);
              }
            })
            .catch(() => {});
          // And the session owner: same story — a long-lived daemon that would
          // otherwise keep executing the old code until someone pkills it. It
          // no-ops on an unchanged build id, so this costs nothing when there
          // is nothing new. After a real swap this window's subscription sits
          // on the dead link, so re-subscribe (and re-attach the host) on the
          // new process; the TurnOwner's steer queue is lost with the exec and
          // the next peekRefresh repopulates the dock from the fresh daemon.
          void import("../owner/client.ts")
            .then(async () => {
              const started = await ownerReload().catch(() => false);
              if (!started) return;
              await waitOwnerReload().catch(() => false);
              if (state.sessionId && state.config?.ownerDaemon) await resubscribeRemote(state.sessionId).catch(() => {});
            })
            .catch(() => {});
          for (const w of loaded.warnings) push("info", `! ${w}`);
        } catch (e) {
          // A broken plugin file must not take /reload down with it — the rest
          // of the reload (config, skills, themes) has already applied.
          push("error", `plugin reload failed: ${(e as Error)?.message ?? e}`);
        }
        // the skill list is cached on the configured directory list, so an edited
        // SKILL.md under the same `skills` key would otherwise serve the old
        // description until a restart
        void import("../skills/load.ts").then((m) => m.resetSkills()).catch(() => {});
        // Regions and the status bar resolve against `statsRev()`: the plugin
        // list just changed, so this bump is what makes a NEW region appear and
        // a REMOVED one's plane be disposed without waiting for another event.
        bumpStats();
        bumpItems();
        // the "reloaded" state is transient and self-describing — float it in the
        // command-output plane like /todo so it dies on the next keypress and
        // never enters the transcript
        setCmdOut(`reloaded config + plugins — model ${state.provider.model} · theme ${themeName()}`);
      })();
    };
    // a result carrying both runs the work first and reloads after: /plugins
    // on/off writes the config file in its task, and reloading before that
    // write lands would re-read the stale file. (Only /plugins pairs them.)
    if (res.task) {
      const task = res.task;
      const reload = res.reload;
      void (async () => {
        try {
          setCmdOut(await task());
        } catch (e) {
          push("error", `error: ${(e as Error).message ?? e}`);
        }
        if (reload) doReload();
      })();
    } else if (res.reload) doReload();
    if (res.picker) openPicker(res.picker);
    // a wizard's run may itself answer with another wizard — chain it
    if (res.prompt) startPrompt(res.prompt);
    // a command may have changed provider/model (/login, /model) — the status
    // bar caches per statsRev(), and an idle session never re-polls on its own.
    // Same for the startup block: it is pushed once and would otherwise freeze
    // the pre-command provider, key state and model on screen.
    bumpStats();
    // a command that rewrote the stored log (/prune compact) must be followed
    // by a replay, or the screen keeps showing seqs/rows that no longer exist
    if (res.storeChanged) refresh();
    // A command result may have changed the model/cwd the virtual chrome header
    // shows. The header is TWO items: the banner line (CHROME_KEY) and the
    // detail block below it (CHROME_KEY - 1) that actually prints
    // "model X (Nk ctx)". Touching only the banner left the detail block frozen
    // at the pre-switch model after /model — the banner re-rendered and the
    // line under it did not.
    for (const k of chromeKeys()) touch(k);
    bumpItems();
    bumpStats();
    bumpCmdOut();
    if (res.exit) gracefulExit(0);
  }

  type CommandResultLike = ReturnType<typeof runSlashCommand>;

  function runSlash(t: string) {
    if (t === "/help" || t === "/?") return setCmdOut(helpText());
    applyResult(runSlashCommand(t, state));
  }

  // ---- prompt wizard hosting (slash commands + plugin UiBridge) ----
  // The interaction logic lives in ./wizard.ts; these just delegate.
  /** The wizard's live state, read by paint/dock/key routing. Delegates to the module. */
  const getPrompt = (): PromptState | null => wizard.state();
  function startPrompt(req: PromptRequest) {
    // Capture the command's run handler; the wizard calls it via deps.run on finish.
    tui.promptHandler = (answers) => {
      try {
        applyResult(req.run(answers, state));
      } catch (e) {
        reportError(`prompt run failed: ${(e as Error).message ?? e}`, e);
      }
    };
    wizard.start({ title: req.title, steps: req.steps, run: (a) => a });
  }

  /** The UiBridge handed to every turn, so plugin tools can ask questions. */
  const uiBridge: UiBridge = {
    select: (title, options, opts) =>
      wizard
        .ask(title, [
          {
            key: "v",
            label: title,
            kind: "select",
            options: options.map((o) => ({ value: o.value, label: o.label ?? o.value })),
            initial: opts?.initial,
          },
        ])
        .then((a) => a?.v),
    input: (title, opts) =>
      wizard
        .ask(title, [
          {
            key: "v",
            label: title,
            kind: "text",
            initial: opts?.initial,
            hint: opts?.hint,
            secret: opts?.secret,
            allowEmpty: opts?.allowEmpty,
          },
        ])
        .then((a) => a?.v),
    wizard: (title, steps) => wizard.ask(title, steps),
  };

  /**
   * (Re)load config and apply everything it controls — caps, theme, warnings.
   * Boot, /new and /reload all run this; a fresh `fox` launch and a /new
   * mid-session see the same world.
   */
  function applyRuntimeConfig() {
    if (!applyConfig) return;
    try {
      const r = applyConfig();
      const collapsed = state.config?.tuiCollapsedChars ?? 240;
      const kept = state.config?.tuiKeptChars ?? 4_000;
      // The registered hook drops lineCache and bumps counts when these move.
      setTuiCaps(collapsed, kept);
      setTuiScrollbar(state.config?.tuiScrollbar ?? true);
      setTuiScrollStep(state.config?.tuiScrollStep ?? 2);
      const wantTheme = state.config?.theme ?? "default";
      // plugin themes register on first buildRegistry, so an unknown name here
      // may just be a plugin theme that has not loaded yet — fall back silently
      if (wantTheme !== themeName()) setTheme(wantTheme);
      for (const w of r.warnings) push("info", `! ${w}`);
      // The welcome block is VIRTUAL (recomputed per frame) but its ROWS are
      // cached per item key, and the frame loop only repaints when dirty. The
      // config load lands after the first paint, so without this the block kept
      // the placeholder provider forever ("model … (131k ctx)", "no API key
      // configured") until something else happened to dirty the screen. Invalidate
      // both chrome keys and ask for a repaint, so the block updates the moment
      // the real config is in.
      for (const k of chromeKeys()) touch(k);
      // Bumping the stats signal both invalidates the status caches and
      // repaints the bar: the SLOT LIST (`statusBar`) and the stats text are
      // cached against statsRev(), which reads that same signal. They used to be
      // a separate counter, and bumping only the signal left statusBarSlots()
      // returning the list cached at boot — from the config as it was BEFORE
      // this load, which is often no config at all.
      bumpItems();
      bumpStats();
    } catch (e) {
      // a broken config was always a one-line exit; keep it that way
      term.end();
      console.error(`fox-agent: ${(e as Error)?.message ?? e}`);
      process.exit(1);
    }
  }

  /**
   * The virtual chrome header — welcome (fresh launch) or session-info (bound
   * session). Computed fresh from state each frame; NOT stored in items[], so
   * refresh() (a store rebuild) never has to decide whether to keep it. This is
   * the Option A root fix for chrome sinking/duplicating. Renders as items[0]
   * via frameInput's prepend.
   */
  
  /** The virtual chrome header, as TWO items: the banner line (info,
   * highlighted) and the detail block (toolbody, dim) — so only the first
   * line carries the highlight, matching the original welcome. */
  function chromeItems(): Item[] {
    // Welcome banner only — for a genuinely fresh launch (pendingSession). A
    // bound session's info line is an EPHEMERAL notice (pushed on create/switch),
    // not a persistent virtual header.
    if (!tui.banner) tui.banner = BANNERS[Math.floor(Math.random() * BANNERS.length)];
    const info = lookupModel(state.provider.model);
    return [
      { k: CHROME_KEY, kind: "info", text: `fox-agent v${VERSION} — ${tui.banner}` },
      {
        k: CHROME_KEY - 1,
        kind: "toolbody",
        text: [
          `working directory: ${state.cwd}`,
          "session none — created on first message",
          ...(state.provider.apiKey
            ? []
            : ["no API key configured — /login opens the setup wizard (saved to ~/.config/fox-agent/config.toml)"]),
          `model ${state.provider.model} (${Math.round(info.contextWindow / 1000)}k ctx) · ${providerDisplayName(state)}` +
            (state.provider.baseUrl && !/api\.openai\.com/.test(state.provider.baseUrl) ? ` · ${state.provider.baseUrl}` : ""),
          "enter send · \\ escapes · ! shell · / commands · esc interrupt · ctrl+t expand all · drag/dbl-click select",
          "/login setup · /model switch · /sessions resume · /usage tokens · /prune context · /upgrade update · /help all",
        ].join("\n"),
      },
    ];
  }
  function chromeVisible(): boolean {
    // Welcome banner only for a genuinely fresh launch (no session yet). A bound
    // session's info line is an ephemeral notice, not a virtual header.
    return !!state.pendingSession && !state.sessionId;
  }

  /** Steers the owner daemon has queued for this session, mirrored on the poll. */
  let remoteSteers: string[] = [];

  /**
   * Ask the owner whether a turn is live here and mirror the answer into
   * `readOnly`. Read-only is a live condition — it comes and goes with the
   * owner's turn — so the boot call seeds it and the poll keeps it current.
   */

  function applyReadOnly(ro: boolean, id: string, announce: boolean, who?: string) {
    if (ro === state.readOnly) return;
    state.readOnly = ro;
    bumpStats(); // the status bar's readOnly segment just changed meaning
    if (!ro) {
      // Stand down the mirrored owner state. A crashed owner leaves its `live`
      // kv saying busy:true forever, and the mirror only refreshes while
      // readOnly — so without this the spinner would run with no turn behind it.
      if (tui.remoteBusy) {
        tui.remoteBusy = false;
        tui.busyMsg = null;
        tui.streamText = null;
        tui.startedAt = 0;
        bumpBusy();
        bumpStream();
      }
    }

    if (ro && announce) {
      // the state it describes is transient (the other process's turn may end
      // at any moment) — float it in the command-output plane like /todo so one
      // keypress dismisses it and it never enters the transcript
      setCmdOut(
        `a turn is running in ${who ?? "another window"} on session ${id} — read-only until it finishes: drafting works, /todo /sessions /usage /help work, but nothing sends or writes`,
      );
    }
  }

  /**
   * Daemon mode: ask the owner whether a turn is live here (the socket
   * equivalent of the PID-file probe). A turn THIS window is running does not
   * make it read-only — the daemon runs it on our behalf.
   */
  async function refreshLockRemote(id: string, announce = true) {
    const running = await runningRemote(id);
    if (state.sessionId !== id) return; // switched while the request was in flight
    applyReadOnly(running && !tui.busy && !tui.ac, id, announce, "the owner daemon");
  }

  function refreshLock(id: string, announce = true) {
    if (state.config?.ownerDaemon) {
      void refreshLockRemote(id, announce).catch(() => {});
    }
  }

  /** Mirror the owner's parked steers for the dock rows (daemon mode). */
  async function peekRefresh(id: string) {
    const steers = await peekRemote(id);
    if (state.sessionId !== id) return;
    const changed = steers.length !== remoteSteers.length || steers.some((s, i) => s !== remoteSteers[i]);
    remoteSteers = steers;
    if (changed) bumpCmdOut();
  }

  /** Queue text for the running turn — locally, or on the owner daemon. */
  function sendSteer(id: string, text: string) {
    if (state.config?.ownerDaemon) {
      remoteSteers.push(text);
      void steerRemote(id, text).catch(() => {});
      return;
    }
    steer(id, text);
  }

  /** Abort the live turn: our own controller if this process holds it, else the owner's. */
  function interruptTurn() {
    if (!state.sessionId) return;
    if (abortTurn(state.sessionId, "user interrupt")) return;
    if (state.config?.ownerDaemon) void abortRemote(state.sessionId).catch(() => {});
  }

  /**
   * Move the harness to another session.
   *
   * The pin is what keeps the store from closing the handle the turn loop is
   * writing to once the picker has opened every other session's database to read
   * its usage — see `pinSession`. Unpinning the old id here rather than in
   * `refresh` keeps the invariant simple: exactly one session is pinned, and it
   * is always the one `state.sessionId` names.
   */
  function switchSession(id: string) {
    if (id === state.sessionId) return;
    if (tui.busy) {
      // a running turn still writes to the old session's store handle and its
      // events are mid-flight — unpinning/releasing here would orphan it
      flash("busy — esc interrupts first");
      return;
    }
    if (state.sessionId) {
      // the old session's resources belong to it — onSessionEnd lets every plugin
      // release what it holds (the bundled pty plugin kills its tmux session here)
      void import("../plugins/load.ts").then((m) => m.fireSessionEnd(state.sessionId, "switch")).catch(() => {});
      unpinSession(state.sessionId);
      detachTuiHost(state.sessionId);
      if (state.config?.ownerDaemon) void sessionEndRemote(state.sessionId).catch(() => {});
    }
    state.pendingSession = false;
    state.readOnly = false;
    remoteSteers = [];
    state.sessionId = id;
    sessionV(id);
    pinSession(id);
    attachTuiHost(id);
    expandedRefs.clear(); // refs are per-session seqs; carrying them over expands unrelated nodes
    tui.expandMode = null; // likewise the ctrl+t fold direction — the new session starts on defaults
    // seq-derived keys collide across sessions, and the settled rows now live in
    // the virtual source; the render memo has no session dimension, so drop it.
    lineCache.clear();
    // per-session token state, same reasoning: statusText() prefers the live
    // figure over the persisted one, so a stale one would override the new
    // session's stored last report until its first call lands
    tui.lastPromptTokens = 0;
    tui.hitTotals = null;
    refresh();
    refreshLock(id);
    // The ephemeral session-info line announces the switch, then dies on the
    // next keypress (like /todo's notices) — a confirmation, not a persistent
    // header that would ride the transcript.
    push("info", `session ${id} · ${state.cwd}`, { ephemeral: true });
  }

  /** Build and show the session overlay. */
  function openPicker(req: PickerRequest) {
    if (req.kind !== "sessions") return;
    tui.sessAllDirs = false;
    tui.overlay = new Picker(currentSessionRows(), {
      title: "sessions — most recently used first",
      // a read-only viewer may create and fork: both write to a NEW session,
      // never the one locked by the owner — after the switch this TUI owns the
      // target and sheds read-only (switchSession -> attachLock). Delete stays
      // owner-only: removing the session another process is live in is its call.
      allowNew: true,
      allowDelete: !state.readOnly,
      allowFork: true,
      allowAll: true,
    });
    bumpOverlay();
  }

  /**
   * Withdraw the most recent waiting message back into the editor — no
   * selector. Queued next-turn messages first (the back off the queue), then
   * parked steers (ctrl+s), which withdrawSteer pulls out of the turn loop
   * before their step boundary arrives. Withdrawing only reverts to undefined
   * when there is nothing left, or the steer already drained into the turn.
   */
  function withdrawLast() {
    const last = queued.pop();
    if (last) {
      chsSet(last.raw);
      bumpQueue(); // the stack shrank: the transcript viewport grew
      return flash("withdrawn — enter resends, esc drops");
    }
    if (state.sessionId) {
      // daemon mode has no remote withdraw yet: take the back off the mirrored copy
      const s = state.config?.ownerDaemon ? remoteSteers.pop() : withdrawSteer(state.sessionId);
      if (s !== undefined) {
        chsSet(s);
        bumpCmdOut();
        return flash("steering withdrawn — enter resends, esc drops");
      }
    }
    return flash("queue is empty");
  }

  function currentSessionRows(): PickerRow[] {
    const scope = tui.sessAllDirs ? {} : { cwd: process.cwd() };
    return sessionRows(
      sessionList({ currentId: state.sessionId, limit: state.config?.sessionListLimit, ...scope }),
      relTime,
      tui.sessAllDirs,
    );
  }

  /**
   * Route a key to the overlay. Returns true when the overlay consumed it, so
   * `onKey` can stop before the input buffer or any of the app's own chords see
   * it — otherwise `d` would delete a session *and* be typed, and `escape` would
   * both close the picker and clear the input.
   */
  function overlayKey(k: Key): boolean {
    if (!tui.overlay) return false;
    if (k.type === "mouse") return true; // the modal owns the screen; clicks do nothing
    if (k.type === "paste") {
      for (const ch of k.text.replace(/\s+/g, "")) tui.overlay.key({ ch });
      bumpOverlay();
      return true;
    }
    let action: PickerAction | null = null;
    if (k.type === "named" && (k.name === "wheelup" || k.name === "wheeldown")) {
      // tuiScrollStep rows per notch, same repeat as the standalone picker;
      // an action (delete confirm etc.) ends the repeat early
      for (let i = 0; i < SCROLL_STEP && !action; i++) {
        action = tui.overlay.key({ name: k.name === "wheelup" ? "up" : "down" });
      }
    } else if (k.type === "char") action = tui.overlay.key({ ch: k.ch });
    else action = tui.overlay.key({ name: k.name, ctrl: k.ctrl });
    bumpOverlay();
    if (!action) return true;
    switch (action.kind) {
      case "cancel":
        tui.overlay = null;
        break;
      case "choose":
        tui.overlay = null;
        switchSession(action.id);
        break;
      case "new": {
        tui.overlay = null;
        const res = runSlashCommand("/new", state);
        if (res?.newSessionId) switchSession(res.newSessionId);
        if (res?.output) push("info", res.output);
        break;
      }
      case "fork": {
        tui.overlay = null;
        const res = runSlashCommand(`/fork ${action.id}`, state);
        if (res?.output) push("info", res.output);
        if (res?.newSessionId) switchSession(res.newSessionId);
        break;
      }
      case "delete": {
        // stays open: cleaning up several sessions should not mean reopening the
        // list between each one. The confirm already happened inside the picker.
        const res = runSlashCommand(`/delete ${action.id} yes`, state);
        if (res?.output) flash(res.output);
        tui.overlay.setRows(currentSessionRows());
        break;
      }
      case "all":
        tui.sessAllDirs = !tui.sessAllDirs;
        tui.overlay.opts.title = tui.sessAllDirs ? "sessions — all directories" : "sessions — most recently used first";
        tui.overlay.setRows(currentSessionRows());
        break;
    }
    return true;
  }

  /**
   * Drop the status bar's "retrying in Ns" label.
   *
   * The retry event sets it, and only the NEXT real output proves the wait
   * ended. Without this the label stayed up for the rest of the turn: the
   * status bar kept reading "retrying in 60s" while the answer streamed
   * normally underneath it.
   */
  function clearRetryLabel() {
    if (tui.busyMsg === null || !tui.busyMsg.startsWith("retrying in ")) return;
    tui.busyMsg = null;
    bumpBusy();
  }

  /**
   * One clean error line in the transcript.
   *
   * Raw provider bodies must never land on the grid verbatim — a 401 from a
   * gateway prints its own multi-line HTML/JSON, which paints over the UI and
   * teaches the user nothing at a glance. The transcript gets the summary and
   * the raw body is dropped.
   */
  function reportError(summary: string, _detail?: unknown) {
    clearRetryLabel();
    // A provider error gets its diagnosis: the likely cause AND the fix. "HTTP
    // 400: Invalid max_tokens value" names a field; "the request asked for more
    // output tokens than this endpoint allows; lower sampling.maxOutputTokens"
    // is something the user can act on.
    const diag = diagnoseProviderError(summary);
    const short = summary.replace(/\s+/g, " ").slice(0, 160);
    const advice = diag ? ` — ${diag.cause}; ${diag.fix}` : "";
    push("error", `error: ${short}${advice}`);
  }

  /**
   * Render one turn's events into the transcript.
   *
   * Both a typed message and a steered one (core starts that turn — see
   * src/loop/steer.ts) come through here, so they render identically: a steered
   * message IS a normal user message. This is a generator because core consumes
   * it: it yields the raw stream and does the painting as a side effect.
   */
  // ---- turn rendering: ONE renderer for typed and steered turns --------
  //
  // Both a typed message (turnStream below) and a turn core starts for a
  // steered message (attachTuiHost's sink) paint through renderEvent, so the
  // two paths cannot drift. The per-turn scratch state lives in the tr*
  // fields and is reset by beginTurnRender on every turn.
  let trMd = "";
  let trUserItem: Item | null = null;
  let trLabels = new Map<string, string>();
  let trArgs = new Map<string, string>();

  /** One turn event -> items. Pure rendering; WHEN a turn runs is not decided here. */
  const renderEvent = (ev: AgentEvent): void => {
    if (ev.type === "user") {
      // the turn persisted the user message — stamp its seq on the in-flight
      // line so the [N] marker appears now, not after the turn settles
      // (continuation turns emit no user event; there is no line to stamp)
      if (trUserItem) {
        trUserItem.seq = ev.seq;
        touch(trUserItem.k);
      }
      // the reply streaming in now will be the NEXT persisted seq — predict it
      // so the streaming tail shows its marker live too (refined when the
      // assistant node actually lands, in case thinking took a slot first)
      tui.streamSeq = ev.seq + 1;
      bumpItems();
    } else if (ev.type === "assistant") {
      // the assistant node landed with its REAL seq — correct the streaming
      // tail's prediction (which guessed ev.seq+1 and drifted when a think
      // block or an earlier step took a slot). From here the marker and its
      // click width are exact, not estimated.
      // It also opens the NEXT step: the reply after a tool call is a new
      // assistant node, so the marker budget resets here.
      if (tui.streamSeq !== ev.seq) {
        tui.streamSeq = ev.seq;
        bumpItems();
      }
      // Stage 3 think-anchor: the step's think row is persisted just before
      // the assistant node; thinkSeq names it. reconcileNode swaps the minted
      // liveThink for the anchored item (same construction as the settled transcript) so
      // the store rebuild and the live view cannot drift on the think block.
      if (ev.thinkSeq > 0 && tui.liveThink && state.sessionId) {
        // Capture the expand state BEFORE reconcileNode — reconcileNode reads
        // the live item's position, and a function call resets TS's narrowing
        // of the captured `let liveThink` (read after → typed never).
        const liveItem: Item = tui.liveThink as Item;
        const wasExpanded = !!liveItem.expanded;
        const anchored = reconcileNode(ev.thinkSeq, { label: new Map(), raw: new Map(), name: new Map() }, [liveItem]);
        if (anchored) {
          if (wasExpanded) expandedRefs.add(ev.thinkSeq);
          tui.liveThink = null;
        }
      }
      // Stage 3b trMd-collapse: the store holds ONE assistant row per step,
      // so the N reply fragments pushed at tool boundaries collapse into the
      // single anchored node via reconcileNode — it removes the fragments and
      // lands the anchored node at the first fragment's position.
      if (state.sessionId && (mdFragments.length > 0 || trMd)) {
        reconcileNode(ev.seq, { label: new Map(), raw: new Map(), name: new Map() }, [...mdFragments]);
        mdFragments.length = 0;
        trMd = "";
        tui.streamText = null;
      } else if (state.sessionId) {
        // An assistant node that carries tool calls has NO text of its own —
        // the reply IS the calls. Nothing streamed, so nothing above anchored
        // it, and the node stayed invisible until the next refresh() rebuilt
        // the transcript from the store at turn end. Its [N] marker then
        // popped into existence after the fact, and the gap in numbering
        // during the turn made the batch look like it skipped a message.
        //
        // Anchor it NOW. `replace` is empty, so the item lands at the end —
        // which is the right place: the tool items do not exist yet (they are
        // created per tool_start, and those arrive after this event).
        reconcileNode(ev.seq, { label: new Map(), raw: new Map(), name: new Map() }, []);
      }
    } else if (ev.type === "reasoning") {
      clearRetryLabel();
      appendToLastThink(ev.delta);
      publishLive(); // think deltas markDirty anyway; piggyback the status
    } else if (ev.type === "text") {
      clearRetryLabel();
      trMd += ev.delta;
      if (tui.streamText !== trMd) {
        tui.streamText = trMd;
        publishLive(); // viewers mirror the streaming text
        bumpStream();
        bumpStats(); // the status bar's "responding" state and ctx figure
      }
    } else if (ev.type === "usage") {
      tui.lastPromptTokens = ev.prompt_tokens; // provider-reported context size
      tui.hitTotals = null; // recordUsage already stored this call's totals
      // The ctx figure in the status bar is derived from this number. It
      // used to invalidate a cache and notify nobody, so the bar kept
      // showing the pre-turn figure until some unrelated event moved.
      bumpStats();
    } else if (ev.type === "tool_start") {
      trLabels.set(ev.id, `${ev.name}${argsSummary(ev.args)}`);
      trArgs.set(ev.id, ev.args);
      tui.liveThink = null; // a tool boundary seals the thinking block before it
      // Flush the reply text FIRST so the tool head lands UNDER the message
      // it answers — not above it. (A tool_start with no flush pushed the
      // head ahead of the still-buffered trMd, inverting the order.)
      if (trMd) {
        mdFragments.push(push("md", trMd, {}));
        trMd = "";
        tui.streamText = null;
      }
      tui.busyMsg = ev.name;
      // Create the head HERE, on tool_start, not on first output: a tool
      // that takes a while and streams nothing (a long build, a test run)
      // would otherwise show nothing at all and the agent looked hung. The
      // head is a NORMAL one — same `» name` label as a settled tool, no
      // "running" suffix and no re-stamping: the status bar's spinner is
      // where progress is shown. The body is FOLDED by default, exactly like
      // a settled one: it used to open here, and tool_end then read that open
      // state back as "the user expanded this" and promoted it into
      // expandedRefs — so every body the turn ever ran stayed expanded for the
      // life of the session. Progress is the status bar's spinner's job; the
      // body is opened deliberately (click / ctrl+t).
      if (!liveTools.has(ev.id)) {
        liveTools.set(ev.id, {
          head: push("toolhead", `» ${trLabels.get(ev.id) ?? ev.name}`, {
            detail: argsJson(trArgs.get(ev.id) ?? ""),
            expanded: tui.expandMode === true || undefined,
          }),
          body: push("toolbody", "", { toolResult: true, expanded: tui.expandMode === true }),
          text: "",
        });
      }
      publishLive(true); // tool flips are sparse enough to write unthrottled
      term.setTitle(`▶ fox — ${state.sessionId || "new"} — ${ev.name}`);
    } else if (ev.type === "tool_output") {
      // Live output of an in-flight call (exec streaming). Shown as a pair
      // of items the deltas mutate; tool_end swaps them for the final result.
      // The pair renders through the same itemRows path as settled items —
      // same head label + expandable input, same body — so streaming and
      // settled show the same content.
      tui.liveThink = null;
      if (trMd) {
        mdFragments.push(push("md", trMd, {}));
        trMd = "";
        tui.streamText = null;
      }
      let live = liveTools.get(ev.id);
      if (!live) {
        // the in-flight head looks like a SETTLED tool head — same `» name`
        // label, no "running" suffix. Progress reads from the status bar's
        // spinner, so the transcript stays uniform instead of growing a
        // second, differently-shaped row per in-flight call.
        live = {
          head: push("toolhead", `» ${trLabels.get(ev.id) ?? "exec"}`, {
            detail: argsJson(trArgs.get(ev.id) ?? ""),
            expanded: tui.expandMode === true || undefined,
          }),
          // folded by default while in flight: a running tool's output is
          // noise until it settles, and the expanded tail would otherwise
          // shove the rest of the transcript off-screen every frame
          body: push("toolbody", "", { toolResult: true, expanded: false }),
          text: "",
        };
        liveTools.set(ev.id, live);
      }
      live.text = (live.text + ev.delta).slice(-KEPT_TOOL_CHARS);
      live.body.text = live.text;
      touch(live.body.k);
      bumpItems();
    } else if (ev.type === "tool_end") {
      tui.liveThink = null;
      // swap the live pair for the settled result, keeping whatever the
      // user unfolded mid-stream open — output you were watching must not
      // snap shut the moment the tool finishes
      const live = liveTools.get(ev.id);
      let headOpen = false;
      let bodyOpen = false;
      if (live) {
        headOpen = !!live.head.expanded;
        bodyOpen = !!live.body.expanded;
        tui.items = tui.items.filter((i) => i !== live.head && i !== live.body);
        liveTools.delete(ev.id);
      }
      if (trMd) {
        mdFragments.push(push("md", trMd, {}));
        trMd = "";
        tui.streamText = null;
      }
      // Stage 2 converge: reconcileNode builds the settled pair the SAME way
      // the settled transcript does (nodeToItems), so the live view and the store rebuild
      // can never drift. The tool result is persisted before tool_end fires,
      // so the row is there. Fall back to the hand-built pair if the read
      // fails (should not happen, but never lose the tool).
      // The live pair was already removed above; pass it as `replace` so the
      // anchored pair lands where it sat. Capture the expand state first.
      const livePair: Item[] = live ? [live.head, live.body] : [];
      const anchoredPair = reconcileNode(ev.seq, {
        label: new Map([[ev.id, `${ev.name}${argsSummary(ev.args)}`]]),
        raw: new Map([[ev.id, ev.args]]),
        name: new Map([[ev.id, ev.name]]),
      }, livePair);
      if (anchoredPair) {
        // carry mid-stream expand into expandedRefs (the mechanism refresh
        // honors), so output you were watching does not snap shut
        if (bodyOpen || tui.expandMode === true || headOpen) expandedRefs.add(ev.seq);
        for (const it of anchoredPair) {
          if (it.kind === "toolhead" && (headOpen || tui.expandMode === true)) it.expanded = true;
        }
      } else {
        // raw text, newlines intact: collapsed rendering shows an arrow line,
        // the expanded view gets the real lines (see itemRows). The [N] marker
        // rides `seq` (rendered as the column-0 gutter chip), NOT baked into
        // text like the old prefix.
        const detail = argsJson(ev.args);
        push("toolhead", `» ${trLabels.get(ev.id) ?? `${ev.name}${argsSummary(ev.args)}`}${ev.ok ? "" : " — failed"}`, { seq: ev.seq, detail, expanded: headOpen || tui.expandMode === true || undefined });
        const bodyOpenFinal = expandedRefs.has(ev.seq) || bodyOpen || tui.expandMode === true;
        if (bodyOpenFinal) expandedRefs.add(ev.seq);
        // todo bodies are markdown task lists — always visible, rendered
        // as trMd (see itemRows mdBody); a task list hidden behind a click is
        // useless and collapsed markdown punctuation looks like garbage
        if (ev.name === "todo") {
          push("toolbody", keepTail(ev.output, KEPT_TOOL_CHARS * 4), { ref: ev.seq, expanded: true, toolResult: true, mdBody: true });
        } else {
          push("toolbody", keepTail(ev.output, KEPT_TOOL_CHARS * 4), { ref: ev.seq, expanded: bodyOpenFinal, toolResult: true });
        }
      }
      // a tool result grows the ctx estimate — the status bar must repaint,
      // same reason as the `usage` branch above
      bumpStats();
    } else if (ev.type === "child_tool") {
      // A subagent's progress: ONE line per delegated session, updated in
      // place with a running count — a 40-call subagent used to print 40
      // identical "session · exec" lines down the transcript. The key drops
      // any "(retry N)" suffix so a retried delegation keeps its one line.
      // A tool boundary like any other: it seals the thinking block.
      tui.liveThink = null;
      if (trMd) {
        mdFragments.push(push("md", trMd, {}));
        trMd = "";
        tui.streamText = null;
      }
      const ckey = ev.session.replace(/ \(retry \d+\)$/, "");
      let child = childItems.get(ckey);
      if (!child) {
        child = { item: push("toolbody", ""), count: 0, last: "" };
        childItems.set(ckey, child);
      }
      if (ev.done) child.count++;
      child.last = ev.name;
      child.item.text = `  ${ev.session} · ${ev.name}${ev.done ? "" : " (running)"}${ev.ok ? "" : " — failed"}${child.count > 1 ? ` · ${child.count} calls` : ""}`;
      touch(child.item.k);
      bumpItems();
    } else if (ev.type === "steered") {
      tui.liveThink = null;
      if (trMd) {
        mdFragments.push(push("md", trMd, {}));
        trMd = "";
        tui.streamText = null;
      }
      push("user", `❯ ${ev.text}`);
      // the dock's steering row is gone the moment the turn claimed the text;
      // `pendingLines` reads the owner's queue, so the dock must re-derive now
      bumpCmdOut();
    } else if (ev.type === "retry") {
      // A retry with no visible trace reads as a hang: the spinner keeps
      // turning and the elapsed clock keeps climbing while nothing happens.
      // The status bar carries the wait; a long quota wait also lands as a
      // `warn` line from the loop, which is the part worth keeping on screen.
      tui.busyMsg = `retrying in ${Math.max(1, Math.round(ev.delay_ms / 1000))}s`;
      bumpBusy();
    } else if (ev.type === "warn") {
      // Harness chatter (a plugin hook that threw, a limit being waited out).
      // Never fatal, always informative — the non-TUI frontends already print
      // these; the TUI used to drop them on the floor.
      push("info", ev.message);
    } else if (ev.type === "done") {
      // turn.ts already persisted the full error to the session log; the
      // transcript gets the one diagnosed line
      if (ev.reason.startsWith("error")) reportError(ev.reason.slice(7));
    }
  };

  /** Open a turn's rendering: the user line, fresh per-turn scratch, busy on. */
  const beginTurnRender = (raw: string): void => {
    // A continuation turn (answering a backgrounded tool result that already
    // landed) has no user line to paint — the result row is in the settled
    // transcript — so only a real user message gets the `❯` item.
    trUserItem = raw ? push("user", `❯ ${raw}`) : null;
    trMd = "";
    trLabels = new Map<string, string>();
    trArgs = new Map<string, string>();
    liveTools.clear();
    // a new turn seals the previous stream: its first reasoning delta must not
    // merge into a replayed think item from history (see liveThink)
    tui.liveThink = null;
    // childItems is module-scoped now (Stage 4): refresh() re-attaches subagent
    // lines across a rebuild. Clear any from a previous turn — their lifetime
    // is the delegation's run.
    childItems.clear();
    setBusy(true);
  };

  /** Close a turn's rendering: flush the tail, clear stream state, notify, refresh. */
  const endTurnRender = (aborted: boolean): void => {
    if (trMd) mdFragments.push(push("md", trMd, {}));
    tui.streamText = null;
    tui.streamSeq = -1; // the turn's stream is over; the settled item carries the real seq
    tui.liveThink = null; // refresh() rebuilds items; no reference may survive it
    // Settle any still-running live tool as interrupted: on abort its result
    // is never persisted (no tool_end), so the pair would otherwise keep its
    // "running" look forever with an empty body. Mark the head so a partially
    // completed tool reads as interrupted, not hung.
    if (aborted) {
      // Remove the in-flight tool pairs entirely: they were never persisted
      // (no tool_end), so showing them leaves a tool that never happened in
      // the transcript. Delete from items — the '[interrupted]' error line
      // already tells the user the turn stopped.
      for (const [, live] of liveTools) {
        tui.items = tui.items.filter((i) => i !== live.head && i !== live.body);
      }
    }
    liveTools.clear();
    setBusy(false);
    tui.ac = null;
    // end-of-turn notification (OSC 9): a turn that ran long enough to walk
    // away from deserves a toast when it lands; errors always announce —
    // even a fast failure is exactly what the user is waiting on. Terminals
    // without OSC 9 drop the sequence silently.
    const ran = Date.now() - tui.startedAt;
    const errored = tui.items[tui.items.length - 1]?.kind === "error";
    if (errored || ran >= 10_000) {
      const secs = Math.round(ran / 1000);
      term.notify(errored ? `fox-agent — turn failed (${secs}s)` : `fox-agent — turn done (${secs}s)`);
      term.flush();
    }
    // title back to the idle header (suggested format: `fox — <session>`)
    term.setTitle(`fox — ${state.sessionId || "new"}`);
    // reconcile the live user marker with stored seq
    refresh();
    // A steer still queued at this point is core's to dispatch (it starts a
    // turn itself — see src/loop/steer.ts). Draining it here too answered the
    // same message twice, one turn later, which is how a steer could look like
    // it had been answered by the NEXT thing the user typed.
    drainQueue();
  };

  async function* turnStream(raw: string, signal: AbortSignal, ctl: AbortController, extra?: { continuationParentId?: string }): AsyncGenerator<AgentEvent> {
    // Hand core the SAME controller this turn runs under. The abort key paths
    // (esc, ctrl+c, graceful exit) all call abortTurn(sessionId), which reads
    // the controller core holds — and nothing registered a typed turn's
    // controller, so those keys did nothing at all. ACP does the same for
    // session/prompt (loop/steer.ts adoptTurnController).
    adoptTurnController(state.sessionId!, ctl);
    // In daemon mode the turn's events are painted by the session subscription
    // (attachRemoteHost, which brackets its own beginTurnRender/endTurnRender),
    // so this generator only drives the request and forwards the raw events.
    const remoteDaemon = state.config?.ownerDaemon === true;
    if (!remoteDaemon) beginTurnRender(raw);
    try {
      // F3: lazy-import the turn loop — it pulls the whole provider/agent graph
      // (~52ms) but is only needed when a turn actually runs, not to paint or
      // accept input. VERSION comes from core/version.ts (light), not here.
      const { runTurn } = await import("../loop/agent.ts");
      for await (const ev of runTurn(
        state.sessionId,
        state.provider,
        raw,
        signal,
        state.config,
        // In daemon mode the bridge stays in THIS process: the owner asks for it
        // over the link (`ui` request) and `registerUiBridge` resolves it, so the
        // question wizard works whether the turn runs here or in the daemon.
        uiBridge,
        "tui",
        extra?.continuationParentId,
      )) {
        if (!remoteDaemon) renderEvent(ev);
        yield ev; // painted; the consumer (typed turn or core's steer dispatch) decides what next
      }
    } catch (e) {
      if (signal.aborted) push("error", "[interrupted]");
      else reportError(`fox-agent error: ${(e as Error).message ?? e}`, e);
    } finally {
      if (!remoteDaemon) endTurnRender(signal.aborted);
    }
  }

  /**
   * The pending session becomes real exactly here — first message, not before.
   *
   * Ownership, not rendering: create + pin + attach the host. It lives OUTSIDE
   * turnStream so a turn driven by core (a steered message) and a typed one
   * share it, and so the renderer stays free of session creation.
   */
  function ensureSession(): string {
    if (state.sessionId) return state.sessionId;
    const s = createSession(state.cwd, state.provider.model);
    state.sessionId = s.id;
    sessionV(s.id);
    state.pendingSession = false;
    pinSession(s.id);
    attachTuiHost(s.id);
    // Session-info line is now an EPHEMERAL notice (dies on the next keypress,
    // like /todo's) — a quick confirmation of the new id, not a persistent
    // header. Chrome stays welcome-only.
    push("info", `session ${s.id} · ${state.cwd}`, { ephemeral: true });
    return s.id;
  }

  /**
   * Send agent-bound text: the path a typed message takes.
   *
   * Core owns the turn loop and the steer queue (src/loop/steer.ts); this just
   * consumes the renderer for text the USER sent, registering the abort
   * controller so esc interrupts it. A steered message takes the same renderer
   * through `attachHost`'s `turn`, so both look identical in the transcript.
   */
  async function sendToAgent(text: string) {
    ensureSession();
    const ctl = new AbortController();
    tui.ac = ctl;
    try {
      for await (const _ev of turnStream(text, ctl.signal, ctl)) {
        // rendering happens inside turnStream; nothing to do with the events here
      }
    } finally {
      if (tui.ac === ctl) tui.ac = null;
    }
  }

  /**
   * Register this TUI as the session's host, so core can start a turn for
   * steered text (a background job finishing, typically) and render it here.
   *
   * Core drives the turn and feeds events to `sink`, the same renderer a typed
   * message goes through: a steered message is a normal user message, so it
   * must not have a second code path. Core decides WHEN; this only decides HOW
   * it looks. The busy/banner bracket comes from the two hooks because the
   * renderer is now a plain sink rather than a generator the client drives.
   */
  /** Unsubscribe handlers installed by `attachRemoteHost`, by session. */
  const remoteOffs = new Map<string, () => void>();
  /** True between a remote turn's first event and its `done`/`turn_end`. */
  let streaming = false;

  /**
   * Daemon mode: follow the session's turns on the owner instead of hosting
   * them here. Every window subscribed renders the same broadcast turn live;
   * `streaming` brackets the render scratch the way begin/endTurnRender does
   * for a locally driven turn.
   */
  async function attachRemoteHost(id: string) {
    const off = await subscribeSession(id, (msg) => {
      if (msg.sessionId !== id) return;
      if (msg.type === "event") {
        const ev = msg.event as AgentEvent;
        if (!streaming) {
          streaming = true;
          bumpCmdOut(); // the steering float disappears as the text is claimed
          beginTurnRender(ev.type === "user" ? ev.text : "");
        }
        renderEvent(ev);
        if (ev.type === "done") {
          streaming = false;
          endTurnRender(ev.reason === "aborted");
        }
      } else if (msg.type === "turn_end" && streaming) {
        streaming = false;
        endTurnRender(msg.reason === "aborted");
      } else if (msg.type === "steers") {
        // The owner PUSHES the queue shape (it is process memory, not SQLite),
        // so the dock row disappears the moment a turn claims the text — the
        // optimistic push in sendSteer is only there to paint it immediately.
        const steers = Array.isArray(msg.steers) ? (msg.steers as string[]) : [];
        remoteSteers = steers;
        bumpCmdOut();
      }
    });
    remoteOffs.set(id, off);
    // The bridge answers `ui` requests the owner daemon sends back while this
    // session's turn runs there (question tool, wizard). Registered until this
    // window detaches the session.
    registerUiBridge(id, uiBridge);
    await attachRemote(id, state.provider, state.config, undefined, { ui: true });
  }

  /** Drop this window's daemon subscription/host for a session. */
  function detachTuiHost(id: string) {
    registerUiBridge(id, undefined);
    const off = remoteOffs.get(id);
    if (off) {
      off();
      remoteOffs.delete(id);
    }
    if (state.config?.ownerDaemon) void detachRemote(id).catch(() => {});
    else detachHost(id);
  }

  /**
   * Re-establish the owner subscription + host after the daemon swapped itself
   * in place (/reload, or a newer client asking an old owner to swap). The old
   * link died with the exec, so the subscription `attachRemoteHost` installed
   * lives on a dead socket; without this the window would render nothing for
   * steered turns until the session is switched.
   */
  async function resubscribeRemote(id: string) {
    const off = remoteOffs.get(id);
    if (off) {
      off();
      remoteOffs.delete(id);
    }
    await attachRemoteHost(id);
  }

  function attachTuiHost(id: string) {
    if (state.config?.ownerDaemon) {
      void attachRemoteHost(id).catch(() => {});
      return;
    }
    attachHost(id, {
      provider: () => state.provider,
      config: () => state.config,
      chat: undefined, // let runTurnCore resolve it
      ui: uiBridge,
      onTurnStart: (text) => {
        bumpCmdOut(); // the steering float disappears as the text is claimed
        beginTurnRender(text);
      },
      onTurnEnd: (reason) => {
        // "aborted" is the done reason runTurnCore reports for an interrupted
        // turn, so the renderer can drop the in-flight tool pairs like it does
        // for an aborted typed turn.
        endTurnRender(reason === "aborted");
      },
      sink: (ev) => renderEvent(ev),
    });
  }

  function drainQueue() {
    if (!queued.length) return;
    const next = queued.shift()!;
    bumpCmdOut(); // the queue box just shrank — that transition repaints NOW,
    // not whenever the dispatched turn first happens to dirty something
    void dispatch(next.raw, next.lit);
  }

  async function dispatch(raw: string, lit = false) {
    // emptiness is judged on the RAW buffer, not the trim: a message of pure
    // whitespace is still a message the user chose to send
    if (!raw) return;
    const t = raw.trim();
    // "!" / "/" only dispatch when they are the FIRST character of the raw
    // buffer: "  !ls hello" is a message that happens to start with spaces
    // (leading whitespace is significant content), not a shell command. The
    // old code trimmed first, so an indented line silently executed.
    if (!lit && raw.startsWith("!")) return void runShell(t.slice(1).trim());
    if (!lit && raw.startsWith("/")) return runSlash(t);
    // @path mentions inline the file's text so the model reads it directly
    await sendToAgent(expandMentions(raw, state.cwd).text);
  }

  const display = () => tui.buf.map((c) => c.c).join("");
  const firstCharLit = () => tui.buf.find((c) => c.c.trim().length > 0)?.lit ?? false;

  function chsSet(text: string) {
    // iterate code points, not UTF-16 units: `split("")` would tear an emoji
    // into surrogate halves, and every later width/delete calculation inherits
    // the damage
    tui.inSelAnchor = null;
    tui.buf = [...text].map((x) => ({ c: x, lit: false }));
    tui.cur = tui.buf.length;
    tui.inputMod.bumpRev();
    bumpBuf();
  }

  function submit() {
    const raw = display();
    // raw length, not trim: pure whitespace is sendable on purpose
    if (!raw) return;
    const lit = firstCharLit();
    const t0 = raw.trim();
    // Read-only is a LIVE question, not a stored flag: the marker exists only
    // while another process runs a turn, so ask it here rather than trusting
    // the 500ms poll — otherwise the first message after the owner's turn ends
    // is refused for up to half a second. Slash commands still flow (the
    // allowlist in runSlashCommand decides what a viewer may run).
    if (state.sessionId) refreshLock(state.sessionId, false);
    if (state.readOnly && (lit || !t0.startsWith("/"))) {
      return flash("read-only — a turn is running in another process here; drafting is fine, sending waits");
    }
    tui.inSelAnchor = null;
    tui.buf = [];
    tui.cur = 0; // a stale index past the new (empty) buffer crashes graphemeBack on the next backspace
    tui.inputMod.bumpRev(); // the layout cache is keyed on this — without it a multi-line message leaves a multi-line input box
    bumpBuf();
    const t = t0;

    // A partial command name resolves to the highlighted hint. Only when there
    // is no argument yet: `/de foo` must not be silently rewritten, since the
    // argument was typed for whatever the user thought they were running.
    if (!lit && t.startsWith("/") && !t.includes(" ")) {
      const matches = matchCommands(t);
      const exact = matches.length === 1 && matches[0].name === t;
      if (!exact && matches.length) {
        const target = matches[Math.min(tui.hintSel, matches.length - 1)];
        tui.hintSel = 0;
        // a command that wants an argument gets completed, not fired — running
        // `/delete` on enter with no id would just print a usage line
        if (target.usage) {
          chsSet(`${target.name} `);
          return;
        }
        return void runSlash(target.name);
      }
    }

    if (tui.busy) {
      // slash commands don't need the agent idle — /todo, /sessions, the prompt
      // wizards all work mid-turn. Only agent-bound text (and !shell, which
      // shares the busy guard) waits in line.
      if (!lit && t.startsWith("/")) return void runSlash(t);
      queued.push({ raw, lit });
      bumpCmdOut(); // the queue box grew — floats only
      return;
    }
    void dispatch(raw, lit);
  }

  /** set by run() once the quarantine is installed; gracefulExit replays it */
  

  /**
   * Set by `restartTui()`: the session to resume once the teardown is done.
   * Consumed at the very end of `gracefulExit`, where an ordinary exit resolves
   * `tui.finish` instead.
   */
  let restartTo: string | null = null;

  /**
   * `/restart` — come down cleanly, then replace this process with a fresh one.
   *
   * Refused while a turn runs: the in-flight reply is not persisted, so
   * exec'ing mid-turn would silently discard work the user is watching. That is
   * the one case worth a hard "no" rather than a warning.
   */
  function restartTui(sessionId: string): string | null {
    if (tui.exiting) return null;
    if (tui.busy) return "a turn is running — esc to interrupt, then /restart";
    restartTo = sessionId;
    gracefulExit(0);
    return null;
  }

  /**
   * Tear down the terminal and let startTui() return, so the caller's
   * `finally { shutdownTools() }` actually runs. Calling process.exit() here
   * would skip it and leak tmux/MCP children.
   */
  function gracefulExit(code = 0): void {
    if (tui.exiting) return;
    tui.exiting = true;
    tui.exitCode = code;
    /**
     * Hard-exit backstop.
     *
     * Shutdown is cooperative: the terminal is torn down, `finish()` resolves,
     * and the caller's `finally` awaits `shutdownTools`. Nothing calls
     * `process.exit()` on a normal exit — the process is expected to reach
     * natural exit once every await settles and no handles remain.
     *
     * That makes one stuck await fatal, with no way out: the resume hint is the
     * LAST thing printed, so the user sees it and then sits at a shell that
     * never returns. The suspects are all third-party or subprocess code — a
     * plugin hook, a tmux call, an LSP server that ignores SIGKILL.
     *
     * So the ladder gets a floor. REF'd on purpose (this is the one timer that
     * must outlive the teardown it is guarding), and generous enough that a
     * normal exit — plugin hooks, tmux kill, the 1.5 s LSP window — finishes
     * long before it. Reaching it is a bug, so it says so on stderr.
     */
    const backstop = setTimeout(() => {
      try {
        // the terminal may already be restored; term.end() is safe to repeat
        term.end();
      } catch {}
      console.error(
        "fox-agent: shutdown did not finish within " +
          `${EXIT_BACKSTOP_MS / 1000}s (a plugin hook, pty or LSP child is stuck) — exiting anyway`,
      );
      process.exit(code);
    }, EXIT_BACKSTOP_MS);
    backstop.unref?.(); // …but never on its own keep the process alive waiting to fire

    // Unsubscribe every region before the terminal goes down. A disposed effect
    // cannot be resurrected by a late signal write, and without this a write
    // arriving between term.end() and process exit would try to paint into a
    // closed terminal.
    for (const d of regionDisposers) d.dispose();
    regionDisposers.length = 0;
    for (const d of pluginRegionEffects.values()) d.dispose();
    pluginRegionEffects.clear();
    try {
      interruptTurn();
    } catch {}
    // Start the tool teardown NOW, so the slow closers (MCP children, the
    // polite LSP exit window, plugin session-end hooks) overlap the terminal
    // teardown + resume hint below instead of stacking after them — that
    // serial stretch read as a hang after exit. The await in cli.ts's finally
    // joins this same in-flight pass (shutdownTools is idempotent during it).
    try {
      void import("../tools/index.ts")
        .then((m) => m.beginShutdown(state.sessionId))
        .catch(() => {}); // shutdown rejects routinely (MCP close, plugin hook) — never surface as "internal error"
    } catch {}
    try {
      if (state.sessionId) unpinSession(state.sessionId);
    } catch {}

    try {
      // clear any OSC 9;4 progress the terminal still shows (quit mid-turn)
      term.progress(0);
    } catch {}
    try {
      // cancel a frame scheduled before exit: the tick gate stops a fresh
      // paint, but clearing here also releases the timer during the teardown
      // window so nothing paints between term.end() and process exit
      if (tui.paintTimer) {
        clearTimeout(tui.paintTimer);
        tui.paintTimer = null;
      }
    } catch {}
    try {
      term.end();
    } catch {}
    try {
      if (tui.mirrorTimer) clearInterval(tui.mirrorTimer); // viewer's live-status fallback poll
      if (tui.mirrorDebounce) clearTimeout(tui.mirrorDebounce);
      tui.mirrorWatcher?.close(); // viewer's fs.watch on the session store
    } catch {}
    try {
      tui.restoreOutputRef?.(); // replay anything captured while the grid was up
    } catch {}
    // A restart comes straight back, so the farewell is noise: the mark, the
    // resume hint and the blank lines would flash into scrollback for a process
    // that is about to re-enter the alt screen a moment later.
    if (!restartTo) {
      // The mark on the shell, after the alt screen is gone — it goes into the
      // scrollback, so it is still there when you scroll back up. Same source as
      // mini's header (logo.ts), so the two cannot disagree about the letters.
      try {
        if (!process.env.FOX_AGENT_NO_RESUME_HINT) {
          console.error("");
          for (const line of foxMarkAnsi(2)) console.error(line);
          console.error("");
        }
      } catch {}
      // leave a resume hint on the shell — the session is one id away. the
      // numeric index is what `fox -c N` resolves against (same list length,
      // or the printed number would resume a different session)
      try {
        if (state.sessionId && !process.env.FOX_AGENT_NO_RESUME_HINT) {
          // The short form is a DETERMINISTIC id prefix (unique across the
          // session set, resolved by the same search-term path /sessions uses),
          // not a list index — `fox -c 2` breaks the moment any session in the
          // list is touched, a prefix survives that. Full id stays as the
          // forever-valid fallback.
          const short = shortResumeArg(state.sessionId, state.config?.sessionListLimit ?? 0);
          console.error(`\x1b[90mto resume: fox -c ${short}\x1b[0m (or fox -c ${state.sessionId})`);
        }
      } catch {}
    }
    // Drop the door before the process goes away: a plugin hook firing during
    // shutdown must not be able to request a restart of a half-dead TUI.
    setRestartHandler(null);
    tui.finish?.();
  }

  function flash(msg: string) {
    tui.flashMsg = msg;
    tui.flashUntil = Date.now() + 900;
    bumpFlash();
    setTimeout(() => {
      if (Date.now() >= tui.flashUntil) bumpFlash();
    }, 950);
  }

  function setBusy(v: boolean) {
    tui.busy = v;
    if (v) {
      tui.startedAt = Date.now();
      tui.busyMsg = null;
      // OSC 9;4 indeterminate: the tab/taskbar shows activity from turn start
      // until end, even when the TUI is in the background
      term.progress(3);
      // running header until the first tool_start overrides it (then endTurn
      // restores the idle title)
      term.setTitle(`▶ fox — ${state.sessionId || "new"}`);
    } else {
      term.progress(0);
    }
    // read-only viewers poll this — publish what the status bar shows
    publishLive();
    bumpBusy();
  }

  // ---- live status channel (owner publishes, read-only viewers poll) ----
  /**
   * What the owner TUI currently shows in its status bar, written to the
   * session kv so a read-only viewer (second terminal) can mirror it: same
   * spinner, same "thinking — exec" label, same streaming text. A fired-and-
   * forgotten write — a viewer that misses one poll just shows one stale
   * frame until the next.
   */
  interface LiveStatus {
    busy: boolean;
    busyMsg: string | null;
    streaming: string | null;
    startedAt: number;
    at: number;
  }
  
  function publishLive(force = false) {
    if (!state.sessionId) return;
    const now = Date.now();
    if (!force && now - tui.lastPublishAt < 250) return; // throttle stream writes
    tui.lastPublishAt = now;
    try {
      kvSet(state.sessionId, "live", {
        busy: tui.busy,
        busyMsg: tui.busyMsg,
        streaming: tui.streamText,
        startedAt: tui.startedAt,
        at: now,
      } satisfies LiveStatus);
    } catch {}
  }

  // ---- input helpers (cursor-aware) ----
  function insertText(text: string, lit = false) {
    deleteInSel(); // pasting over a selection replaces it
    const chars: Ch[] = [];
    for (const ch of text) chars.push({ c: ch === "\t" ? " " : ch, lit });
    tui.buf.splice(tui.cur, 0, ...chars);
    tui.cur += chars.length;
    tui.inputMod.bumpRev();
    bumpBuf();
  }
  /** next cursor position one word away in `dir` (-1 left, +1 right) */
  function wordBoundary(dir: -1 | 1): number {
    const isWord = (i: number) => /\S/.test(tui.buf[i]?.c ?? " ");
    let i = tui.cur;
    if (dir < 0) {
      while (i > 0 && !isWord(i - 1)) i--;
      while (i > 0 && isWord(i - 1)) i--;
    } else {
      while (i < tui.buf.length && !isWord(i)) i++;
      while (i < tui.buf.length && isWord(i)) i++;
    }
    return i;
  }
  function toggleExpand(it: Item, batch = false) {
    // toolhead too: the "▸ input — click or ctrl+t" affordance is painted only
    // when argsFull produced a detail, and without this branch clicking it did
    // nothing — the reported "tool call content doesn't display" bug
    if (it.kind !== "think" && it.kind !== "toolbody" && it.kind !== "toolhead") return;
    if (!it.expanded) {
      fillDetail(it); // first expand pays the pretty-print, not the load
      // a body whose text was cut for display (or whose model-facing view is a
      // truncated excerpt) backfills from the stored row here: expanding must
      // reveal everything the tool returned, not a longer slice of the same cut
      if (it.toolResult && it.truncated && it.ref != null) {
        const full = fullBody(it.ref);
        if (full != null && full.length > it.text.length) {
          it.text = full;
          it.truncated = false; // now showing the stored original: no longer cut
        }
      }
    }
    it.expanded = !it.expanded;
    if (it.ref != null) {
      if (it.expanded) expandedRefs.add(it.ref);
      else expandedRefs.delete(it.ref);
    }
    // A settled item's slot carries its own expansion override (ctrl+t writes
    // it). Keep that override in step with this explicit toggle, or a later
    // touchSeq would re-materialize the stale ctrl+t direction. Live overlay
    // items have no settled slot, so this is a no-op for them.
    if (transcript.hasKey(it.k)) transcript.syncExpandedItem(it.k, !!it.expanded);
    touch(it.k);
    // ctrl+t toggles N items in a loop and bumps once at the end; a single
    // click toggles one and wants the repaint now.
    if (!batch) bumpItems();
  }

  /**
   * True when a toolhead's full input is already visible on the head line —
   * single-line detail that fits the screen width. There is nothing left to
   * reveal, so the affordance text is noise and a click must not fold/unfold.
   * Head renders as "▸ " + text + " · " + detail from column 1.
   *
   * Called per collapsed head per frame, so it must not trigger the lazy
   * pretty-print: real args ALWAYS pretty-print multi-line (the brace lines
   * alone), so a deferred head with any content never fits — only the
   * degenerate "{}"/one-liner cases fill and take the width test.
   */
  function toolInputFits(it: Item): boolean {
    if (it.kind !== "toolhead") return false;
    if (!it.detail) {
      const raw = (it.argsRaw ?? "").trim();
      if (raw && raw !== "{}") return false;
      fillDetail(it); // degenerate args: cheap, and it.detail is now real
    }
    if (!it.detail || it.detail.includes("\n")) return false;
    return 2 + Bun.stringWidth(it.text) + 3 + it.detail.length <= tui.W;
  }

  /** Deferred argsJson: fill once, on first expand/degenerate width-test. */
  function fillDetail(it: Item): void {
    if (it.detail || it.argsRaw === undefined) return;
    it.detail = argsJson(it.argsRaw);
  }

  // ---- keyboard ----
  /** Floating command output (/help, /todo, /usage…): painted above the dock
   *  like the slash hints, never pushed into the transcript. Dismissed by any
   *  keypress or click. Slash hints outrank it while a "/" command is typed. */
  
  function setCmdOut(text: string) {
    tui.cmdOut = text.split("\n");
    bumpCmdOut();
  }
  function onKey(k: Key) {
    // any real input dismisses transient help/command output first — a glance,
    // not something to scroll past forever
    // popups shed on any key — except escape, which owns dismissal itself so
    // one press can't both close a popup and fall through to aborting the turn
    if (tui.cmdOut && !(k.type === "named" && k.name === "escape")) {
      tui.cmdOut = null;
      bumpCmdOut();
    }
    if (tui.items.some((i) => i.ephemeral)) {
      tui.items = tui.items.filter((i) => !i.ephemeral);
      clampScroll();
      bumpItems();
      bumpScroll();
    }
    // the modal gets first refusal on every key (see overlayKey)
    if (overlayKey(k)) return;
    // an open question wizard owns the input dock next (see promptKey)
    if (wizard.key(k)) return;
    // Plugin keybindings, consulted before the harness's own handling so a
    // plugin can shadow a built-in chord. Only NAMED keys can be claimed: a bare
    // character is typing, and letting a plugin swallow one would break the
    // input dock in a way no error message could explain. `chordOf` returns null
    // for paste/mouse, so those keep their own dispatch paths.
    if (k.type === "named") {
      const chord = chordOf(k);
      if (chord) {
        for (const p of activePlugins()) {
          const hit = p.keybindings?.find((b) => normalizeChord(b.key) === chord);
          if (!hit) continue;
          void Promise.resolve()
            .then(() =>
              hit.run({
                sessionId: state.sessionId || null,
                cwd: state.cwd,
                insertText: (text) => insertText(text),
                runCommand: (line) => runSlash(line),
                notify: (message) => flash(message),
              }),
            )
            .catch((e: unknown) => flash(`plugin '${p.name}' key ${chord} failed: ${(e as Error).message.slice(0, 120)}`));
          return;
        }
      }
    }
    if (k.type === "paste") {
      // a drag-and-drop arrives as pasted path text — quote/file:// forms both.
      // When every token names a real file, insert mentions, not raw text.
      const toks = k.text.trim().split(/\s+/).filter(Boolean);
      const paths = toks.map((t) => droppedPath(t, state.cwd));
      if (toks.length && paths.every(Boolean)) return insertText(paths.map((p) => `@${p}`).join(" ") + " ");
      return insertText(k.text, true);
    }
    if (k.type === "mouse") return onMouse(k.action, k.x, k.y);
    if (k.type === "char") {
      deleteInSel(); // typing over a selection replaces it, as in any editor
      const prev = tui.buf[tui.cur - 1];
      if (prev && prev.c === "\\" && !prev.lit) {
        tui.buf.splice(tui.cur - 1, 1, { c: k.ch, lit: true }); // \x -> literal char
      } else {
        tui.buf.splice(tui.cur, 0, { c: k.ch, lit: false });
        tui.cur++;
      }
      tui.hintSel = 0;
      tui.inputMod.bumpRev();
      // TYPING: dock and hint popup only. Deliberately NOT bumpAll — the
      // transcript must not re-derive (O(session)) for a character the
      // transcript does not display. This single call site is the hot path the
      // reactive rewrite exists to make cheap.
      bumpBuf();
      bumpHintSel();
      return;
    }
    const { name, ctrl } = k;

    if (name === "wheelleft" || name === "wheelright") {
      // Horizontal wheel: there is no horizontal scroll anywhere in the TUI —
      // prose is wrapped, not panned — so the only surface where a sideways
      // notch means something is the input dock, where it moves the caret the
      // same way the vertical notch does. Elsewhere it is deliberately inert
      // rather than reinterpreted, which is exactly the bug this replaces.
      const wy = k.y ?? tui.lastMouse.y;
      tui.lastMouse = { x: k.x ?? tui.lastMouse.x, y: wy };
      if (wy >= dockTopY()) {
        const dir = name === "wheelleft" ? -1 : 1;
        const next = Math.max(0, Math.min(tui.buf.length, tui.cur + dir * SCROLL_STEP));
        if (next !== tui.cur) {
          tui.cur = next;
          tui.inSelAnchor = null;
          bumpBuf();
        }
      }
      return;
    }

    if (name === "wheelup" || name === "wheeldown") {
      const up = name === "wheelup";
      // With the slash-command roster showing, the wheel walks the hint list —
      // the same arrows do — instead of scrolling the transcript under it.
      const hints = hintMatches();
      if (hints.length > 1) {
        // tuiScrollStep hints per notch (SCROLL_STEP), matching the transcript
        // and picker — one config value drives every wheel scroll.
        tui.hintSel = Math.max(0, Math.min(hints.length - 1, tui.hintSel + (up ? -SCROLL_STEP : SCROLL_STEP)));
        bumpHintSel();
        return;
      }
      // route by position: over the dock the wheel walks the input caret, and
      // the dock's caret-follow carries the visible window with it; anywhere
      // else it scrolls the transcript. (A modal consumed the wheel already —
      // overlayKey/promptKey run before this.)
      const wy = k.y ?? tui.lastMouse.y;
      tui.lastMouse = { x: k.x ?? tui.lastMouse.x, y: wy };
      if (wy >= dockTopY()) {
        // Only claim the notch if the caret can actually move. At the first or
        // last visual row `moveCaretVertical` clamps to the index it is already
        // on, so consuming the event unconditionally left the wheel dead at the
        // boundary: the box was at its row cap, nothing scrolled, and out of
        // sync with the dock the notch did nothing at all. Falling through makes
        // the edge of the buffer feel like the end of a scroll.
        const before = tui.cur;
        moveCaretVertical(up ? -1 : 1, false);
        if (tui.cur !== before) return;
      }
      const dir = up ? -SCROLL_STEP : SCROLL_STEP; // tuiScrollStep rows per wheel tick
      if (tui.stick && dir < 0) tui.stick = false;
      tui.scrollTop += dir;
      clampScroll();
      // re-stick at the bottom is paint()'s job now (scrollTop >= max)
      // The 8ms paint schedule coalesces a burst at its FINAL offset while
      // keeping every tick's visible latency under one schedule window —
      // including a mid-burst direction change, which used to idle behind
      // the 33ms interval.
      bumpScroll();
      return;
    }
    if (name === "c" && ctrl) {
      // A live input selection copies its text, as it does everywhere else —
      // through the same copyText path as the transcript, so both report the
      // same confirmation. The selection is dropped: what was copied is staged
      // nowhere, and a stale highlight would lie about that.
      const ir = tui.inputMod.inSelRange(tui.inSelAnchor, tui.cur);
      if (ir) {
        const text = tui.buf.slice(ir[0], ir[1]).map((c) => c.c).join("");
        tui.inSelAnchor = null;
        bumpBuf();
        void copyText(text);
        return;
      }
      // A live selection makes ctrl+c mean copy, as it does everywhere else.
      // It is consumed here rather than falling through, so the same keystroke
      // cannot both copy and abort the turn.
      if (hasSel()) {
        void copySelection();
        clearSel();
        return;
      }
      // Text in the box wins over abort: ctrl+c first clears the draft (the
      // universal "get my line back" gesture), and only an EMPTY box means
      // "stop the turn". Previously a busy turn ate the keystroke and a typed
      // draft could not be cleared without also killing the agent.
      if (tui.buf.length) {
        tui.buf = [];
        tui.cur = 0;
        tui.inputMod.bumpRev();
        // The dock repaints on `bufV`, not on the input module's own revision —
        // bumping only the latter left the cleared text on screen until the next
        // keystroke dirtied something the dock actually reads. `flash` does not
        // help either: it bumps the status region, and the stale draft is in the
        // dock.
        bumpBuf();
        flash("cleared");
        return;
      }
      if (tui.busy) {
        interruptTurn();
        return;
      }
      // `return` matters: without it this fell through to the ctrl+d branch
      // below, so one keystroke ran gracefulExit twice. It is idempotent today,
      // which is the only reason that was invisible.
      gracefulExit(0);
      return;
    }
    if (name === "d" && ctrl) return gracefulExit(0);
    if (name === "s" && ctrl) {
      // Steer: agent-bound text joins the RUNNING turn at the next step
      // boundary instead of waiting behind it. Slash and !shell keep their
      // usual meaning; with an empty box the oldest queued message goes.
      if (tui.busy && state.sessionId && !state.readOnly) {
        const raw = display();
        const lit = firstCharLit();
        const t = raw.trim();
        if (raw && (lit || !(t.startsWith("/") || t.startsWith("!")))) {
          tui.buf = [];
          tui.cur = 0;
          tui.inputMod.bumpRev();
          sendSteer(state.sessionId, raw);
          // the steering stack just grew, which shrinks the transcript viewport
          bumpQueue();
          return flash("steering — delivered after the current tool");
        }
        if (!raw && queued.length) {
          const [m] = queued.splice(0, 1);
          sendSteer(state.sessionId, m.raw);
          bumpQueue(); // one queue row out, one steering row in: same height, new text
          return flash("steering queued message — delivered after the current tool");
        }
      }
      return submit();
    }
    if (name === "up" && ctrl) {
      withdrawLast(); // pop the back of the queue into the editor — no selector
      return;
    }
    if (name === "t" && ctrl) {
      // unfold/fold everything expandable — thinking blocks, tool outputs, long tool heads
      const expandable = (it: Item) =>
        it.kind === "think" || it.kind === "toolbody" || (it.kind === "toolhead" && (!!it.detail || it.argsRaw !== undefined));
      const anyFolded = transcript.anyFolded() || tui.items.some((it) => expandable(it) && !isExpanded(it));
      // remember the direction: every expandable item born from now on
      // (a streaming tool body, the next think block, a replayed transcript)
      // must arrive in the mode the user chose, or the toggle keeps losing
      tui.expandMode = anyFolded;
      // Settled history flips slot metadata only — no item is materialized. The
      // overlay (live think / tool pairs / subagent lines) is toggled in place,
      // as before. One bump repaints once.
      // Keep the host's own expansion set in step with the slot metadata: it is
      // what a later rebuild (a ctx op touching that seq) falls back to. The
      // display projection is metadata only — this walks nodes, not bodies.
      for (const n of displayNodes()) {
        if (n.deleted || (n.role !== "think" && n.role !== "tool")) continue;
        if (anyFolded) expandedRefs.add(n.seq);
        else expandedRefs.delete(n.seq);
      }
      const changed = transcript.setAllExpanded(anyFolded);
      let liveChanged = 0;
      for (const it of tui.items) {
        if (!expandable(it)) continue;
        if (isExpanded(it) === anyFolded) continue;
        if (!anyFolded) fillDetail(it); // about to expand: defer-pay here too
        toggleExpand(it, true); // batch: the bump comes once after the loop
        liveChanged++;
      }
      // The virtual source dropped the materialized items it flipped and has no
      // per-key revision for that; the render memo is keyed by revision, so
      // clear it once. This clears CACHED rows — it never materializes history.
      if (changed || liveChanged) lineCache.clear();
      bumpItems();
      flash(anyFolded ? "all unfolded" : "all folded");
      return;
    }
    if (name === "v" && ctrl) {
      void clipRead(term).then((p) => {
        if (!p) return;
        insertText(p, true);
      }).catch(() => {}); // clipboard read is best-effort — a rejection must not surface as "internal error"
      return;
    }
    if (name === "escape") {
      // escape sheds one thing at a time: a command-output popup, input
      // selection, transcript selection, then the turn — and then NOTHING.
      // A popup on screen is what the user is most plausibly dismissing, and
      // it must cost the escape alone, not also the running turn (overlay and
      // question wizards already refused above). The old final branch cleared
      // the draft, so a stray esc (or the esc an SS3/alt chord degraded from)
      // wiped a typed message the user wanted back; the draft is recoverable
      // only by retyping, so escape never touches it.
      if (tui.cmdOut) {
        tui.cmdOut = null;
        bumpCmdOut();
        return;
      }
      if (tui.inputMod.inSelRange(tui.inSelAnchor, tui.cur)) {
        tui.inSelAnchor = null;
        bumpBuf();
        return;
      }
      if (hasSel()) {
        clearSel();
        return;
      }
      if (tui.busy) interruptTurn();
      return;
    }
    // Page/home/end keys are transcript-first: they scroll (pgup/pgdn by a
    // viewport page, home to the oldest row, end re-sticks to the live bottom).
    // They used to route by where the MOUSE last sat — a pointer that happened
    // to rest over the dock silently turned them into input-caret keys, which
    // is the "pgup/pgdn/home/end don't scroll" report. Ctrl+pgup/pgdn and
    // ctrl+home/end still move the input caret (a deliberate chord, not an
    // accident of pointer position); the wheel already routes by real position.
    if (name === "pageup" || name === "pagedown") {
      if (ctrl) {
        const dir = name === "pageup" ? -1 : 1;
        const n = Math.max(1, dockGeom().shownCount);
        for (let i = 0; i < n; i++) moveCaretVertical(dir, false);
        return;
      }
      if (name === "pageup") {
        tui.stick = false;
        tui.scrollTop -= Math.floor(viewportH() * 0.8);
        clampScroll();
        paintNow();
        return;
      }
      tui.scrollTop += Math.floor(viewportH() * 0.8);
      clampScroll();
      // re-stick at the bottom is paint()'s job now (scrollTop >= max)
      paintNow();
      return;
    }
    if (name === "home") {
      if (ctrl) {
        tui.cur = 0;
        tui.inSelAnchor = null;
        bumpBuf();
        return;
      }
      tui.stick = false;
      tui.scrollTop = 0;
      paintNow();
      return;
    }
    if (name === "end") {
      if (ctrl) {
        tui.cur = tui.buf.length;
        tui.inSelAnchor = null;
        bumpBuf();
        return;
      }
      tui.stick = true;
      paintNow();
      return;
    }
    if (name === "return") {
      const prev = tui.buf[tui.cur - 1];
      if (prev && prev.c === "\\" && !prev.lit) {
        tui.buf.splice(tui.cur - 1, 1, { c: "\n", lit: true });
        tui.inputMod.bumpRev();
        bumpBuf();
      } else submit();
      return;
    }
    if (name === "backspace") {
      if (!deleteInSel() && tui.cur > 0) {
        // alt/ctrl+backspace deletes the previous word, as it does in every
        // shell and editor; plain backspace deletes one grapheme, which may be
        // several buffer entries (emoji, combining marks, flags).
        const from = ctrl || k.meta ? wordBoundary(-1) : tui.cur - graphemeBack(tui.buf, tui.cur);
        tui.buf.splice(from, tui.cur - from);
        tui.cur = from;
        tui.inputMod.bumpRev();
      }
      tui.hintSel = 0;
      bumpBuf();
      bumpHintSel();
      return;
    }
    if (name === "delete") {
      if (!deleteInSel() && tui.cur < tui.buf.length) {
        // forward-delete is the same problem mirrored: remove the whole cluster
        // starting here, not its first code point
        const end = tui.cur + graphemeForward(tui.buf, tui.cur);
        tui.buf.splice(tui.cur, end - tui.cur);
        tui.inputMod.bumpRev();
      }
      bumpBuf();
      return;
    }
    if (name === "left" || name === "right") {
      const dir = name === "left" ? -1 : 1;
      if (k.shift) {
        // extend the selection; the caret is the moving end
        if (tui.inSelAnchor === null) tui.inSelAnchor = tui.cur;
        tui.cur = ctrl || k.meta ? wordBoundary(dir) : Math.max(0, Math.min(tui.buf.length, tui.cur + dir));
      } else {
        const r = tui.inputMod.inSelRange(tui.inSelAnchor, tui.cur);
        tui.inSelAnchor = null;
        if (r) tui.cur = dir < 0 ? r[0] : r[1]; // a plain arrow collapses to an edge
        // ctrl/alt+arrow = word-wise motion (the decoder reports CSI modifiers)
        else if (ctrl || k.meta) tui.cur = wordBoundary(dir);
        else tui.cur = Math.max(0, Math.min(tui.buf.length, tui.cur + dir));
      }
      bumpBuf();
      return;
    }
    if (name === "up" || name === "down") {
      // With the command roster showing, arrows walk the list (a bare command
      // word has no multi-line caret to move anyway); elsewhere they move the
      // caret through the wrapped input.
      const n = hintMatches().length;
      if (n > 1) {
        tui.hintSel = Math.max(0, Math.min(n - 1, tui.hintSel + (name === "up" ? -1 : 1)));
        bumpHintSel();
        return;
      }
      // Move the caret only if it CAN move, then fall through to scrolling.
      //
      // These two lines used to be `moveCaretVertical(...); return;` — an
      // unconditional return, so an arrow at the first or last visual row was
      // swallowed: the caret clamped to the index it already held and the
      // transcript never moved. With a one-line draft (the normal case) every
      // arrow press did nothing at all, so a reply taller than the window could
      // not be scrolled back with the keys the status bar advertises. The wheel
      // already had this fall-through; the arrows did not.
      const up = name === "up";
      const before = tui.cur;
      moveCaretVertical(up ? -1 : 1, !!k.shift);
      if (tui.cur !== before) return;
      const dir = up ? -SCROLL_STEP : SCROLL_STEP; // tuiScrollStep rows per press
      if (tui.stick && dir < 0) tui.stick = false;
      tui.scrollTop += dir;
      clampScroll();
      bumpScroll();
      return;
    }
    if (name === "tab") {
      const all = hintMatches();
      if (all.length) {
        const target = all[Math.min(tui.hintSel, all.length - 1)];
        // completing to a command that takes an argument leaves a trailing space
        // so the next keystroke starts the argument rather than extending a name
        chsSet(target.usage ? `${target.name} ` : target.name);
        tui.hintSel = 0;
      } else {
        // no completion in play — tab is just whitespace the user wants to send
        insertText("\t");
      }
      return;
    }
  }

  /**
   * Commands matching what is typed, or none when the input is not a bare
   * command word. One helper for the popup, tab, up/down and submit — those were
   * four separate `COMMANDS.filter(startsWith)` calls that had to agree on the
   * ordering for `hintSel` to mean anything, and the matcher itself now lives in
   * `commands.ts` so fuzzy matching improved all of them at once.
   */
  function hintMatches(): CommandSpec[] {
    // the input dock is answering a question, not naming a command
    if (getPrompt()) return [];
    const d = display();
    if (firstCharLit() || !d.startsWith("/")) return [];
    // an argument being typed still shows its command, so the usage hint stays
    // visible — but only while the argument is unambiguous (one match)
    return matchCommands(d);
  }

  // ---- mouse ----
  /** the transcript row under screen row y, or null if y is not the transcript */
  function transcriptRow(y: number): number | null {
    // the PAINTED frame, not a rebuild: mid-stream a fresh layout can shift
    // rows (scrollbar flip, queue rows), and a row off is click drift
    const fr = tui.painted;
    if (!fr) return null;
    if (y < 0 || y >= fr.vh) return null;
    const row = y + fr.scrollTop;
    return row >= 0 && row < fr.total ? row : null;
  }

  /**
   * The cell column a click at screen x lands on WITHIN a transcript row's
   * CONTENT.
   *
   * That is not always column 1: a row carrying a [N] marker chip starts its
   * content at `MARKER_W(seq) + 1` (the chip PLUS its gap column). The old
   * mapping subtracted a flat 1, so on a marked row every click resolved
   * chipWidth columns too far right — the selection began mid-content and the
   * copied text was displaced with it, getting worse the larger the seq got
   * ([9] is 3 cells, [100] is 5). Reads the PAINTED frame for the row's owner,
   * like every other hit-test, so it cannot disagree with the pixels.
   */
  function transcriptCol(x: number, row: number): number {
    const fr = tui.painted;
    // The window slice is addressed the same way paint() and the click hit-test
    // address it: rows[0] is ABSOLUTE row (scrollTop - winOffset), so the
    // viewport index is `row - winBase`. Reading `row - scrollTop` (which is
    // just y) skipped winOffset and looked up the WRONG row's owner — the
    // chip width then came from a different item, or from none, and the whole
    // selection shifted.
    const winBase = fr ? fr.scrollTop - fr.winOffset : 0;
    const winIdx = row - winBase;
    // The seq whose chip this ROW carries, or undefined. Only the item's first
    // row has one, and a markerCont item (a tool body) has none at all — a tool
    // pair shows ONE chip on its head. Deciding per ITEM made the body's
    // selection subtract a gutter it never painted.
    let seq: number | undefined;
    if (fr && winIdx >= 0 && winIdx < fr.owner.length) {
      const it = tui.paintedSource?.itemByKey(fr.owner[winIdx]);
      const isFirstRow = winIdx === 0 || fr.owner[winIdx - 1] !== fr.owner[winIdx];
      if (it && isFirstRow) seq = rowSeq(it);
    }
    return Math.max(0, x - contentOrigin(seq));
  }

  /**
   * All three mouse events go through one arbiter.
   *
   * The press/drag/release rules live in `gestureFor` so they can be tested
   * without a terminal; this function is only the effects. Note that `onClick`
   * — and therefore `toggleExpand` — is reachable from exactly one place: a
   * release that `gestureFor` classified as a click. There is no path from a
   * button-down to a toggle any more, which is the reported bug.
   */
  /**
   * Paint + flush synchronously, outside the frame interval.
   *
   * Pointer interactions (drag-select, scrollbar scrub, wheel) and scroll
   * keys paint immediately: coalescing them through the 33ms poll made a
   * fast drag rubber-band and a scroll feel like it moved "one tick late" —
   * motion events arrive every few ms and the poller folded them into one
   * frame a full interval after the pointer had already moved on. Input
   * events are the one place latency beats batching; the coalescer remains
   * for stream/spinner work.
   */
  
  /**
   * The name is historical: every caller used to paint synchronously, so a
   * burst of queued pointer/scroll events serialized one full (stale) paint
   * per event — each blocking the thread while the backlog grew, nothing
   * ever overriding the frame in flight. All events now land on the
   * coalescing schedule instead: each just raises the flag, and the single
   * pending paint renders the LATEST state. Latest-wins overrides backlog.
   */
  function paintNow() {
    bumpAll();
  }

  function onMouse(action: "down" | "drag" | "up", x: number, y: number) {
    tui.lastMouse = { x, y };
    const g = gestureFor(action, tui.press, x, y);
    // every mouse path below ends in syncPaint(); pointer feedback paints
    // NOW (see paintNow) instead of waiting for the frame interval
    const syncPaint = () => paintNow();
    if (action === "down") {
      // Scrollbar strip at the right edge: press jumps, drag scrubs. Dead when
      // tuiScrollbar is off — no strip is painted, so no dead click zone either.
      const fr = tui.painted;
      if (SCROLLBAR && fr?.sbShowing && x >= tui.W - 1 && y < fr.vh) {
        tui.press = { x, y, moved: false, scrollbar: true };
        tui.stick = false;
        tui.scrollTop = scrollbarScrollTop(fr.total, fr.vh, y);
        clampScroll();
        syncPaint();
        return;
      }
      // Press inside the input dock: position the caret there; a following drag
      // extends an input selection instead of a transcript one. One selection
      // at a time, region-scoped: the dock owns the press, so any transcript
      // selection dies here.
      const ii = tui.inputMod.inputIndexAt(x, y);
      if (ii !== null) {
        clearSel();
        tui.cur = ii;
        tui.inSelAnchor = ii;
        tui.press = { x, y, moved: false, input: true };
        syncPaint();
        return;
      }
      const row = transcriptRow(y);
      tui.press = { x, y, moved: false };
      // Any press drops the previous selection — BOTH kinds, region-scoped:
      // the transcript owns the press, so a lingering input anchor dies too,
      // or the dock would keep its highlight while the transcript selects.
      clearSel();
      tui.inSelAnchor = null;
      if (row !== null) {
        tui.selA = { row, col: transcriptCol(x, row) };
        tui.selB = tui.selA;
      }
      return;
    }
    if (action === "drag") {
      if (tui.press?.scrollbar) {
        const fr = tui.painted;
        if (fr) {
          tui.stick = false;
          tui.scrollTop = scrollbarScrollTop(fr.total, fr.vh, y);
          clampScroll();
        }
        tui.press.moved = true;
        syncPaint();
        return;
      }
      if (tui.press?.input) {
        // round=true: the caret sits BETWEEN chars (a selection edge), so a drag
        // snaps at the half-cell — the first cell moved now selects 1 char, not 0
        const ii = tui.inputMod.inputIndexAt(x, y, true);
        if (ii !== null && ii !== tui.cur) {
          tui.cur = ii; // anchor stays where the press landed
          tui.press.moved = true;
          syncPaint();
        }
        return;
      }
      if (g.kind !== "extend") return;
      // A motion frame does not by itself mean the pointer moved: terminals
      // (notably Windows Terminal) send btn-32 frames for zero-distance holds,
      // which would mark every press "moved" and turn its release into a copy
      // — clicks would never toggle. Only a real position change counts.
      if (x !== tui.press!.x || y !== tui.press!.y) {
        tui.press!.moved = true;
        tui.press!.x = x;
        tui.press!.y = y;
      } else return;
      if (!tui.selA) return;
      // Dragging past an edge scrolls, so a selection can outrun the screen.
      if (y < 0 || y >= viewportH()) {
        tui.stick = false;
        tui.scrollTop += y < 0 ? -SCROLL_STEP : SCROLL_STEP;
        clampScroll();
      }
      const row = transcriptRow(Math.max(0, Math.min(viewportH() - 1, y)));
      if (row === null) return;
      tui.selB = { row, col: transcriptCol(x, row) };
        syncPaint();
      return;
    }
    const wasInput = tui.press?.input;
    const wasScrollbar = tui.press?.scrollbar;
    tui.press = null;
    if (wasScrollbar) return; // a scrub is not a click
    // An input-dock gesture: a drag leaves its selection AND copies it (same
    // contract as a transcript drag); a tap just moved the caret, so drop the
    // zero-width anchor.
    if (wasInput) {
      if (tui.inSelAnchor === tui.cur) tui.inSelAnchor = null; // a tap, not a drag
      else if (tui.inSelAnchor !== null) {
        const it = tui.inputMod.inputText();
        const [a, b] = [Math.min(tui.inSelAnchor, tui.cur), Math.max(tui.inSelAnchor, tui.cur)];
        void copyText(it.slice(a, b));
      }
      syncPaint();
      return;
    }
    // A drag selects and copies; it must never also toggle what it passed over.
    if (g.kind === "copy") {
      if (hasSel()) void copySelection();
      return;
    }
    if (g.kind !== "click") return;
    // A tap: the selection it staged is a single cell, so drop it and treat
    // this as the click it turned out to be.
    clearSel();
    // Multi-click: double selects the word, triple the line, quad clears,
    // then the cycle repeats. A multi-click never fires onClick — the second
    // click of a double-click must not re-toggle what the first one flipped.
    const now = Date.now();
    const sameSpot = Math.abs(x - clickStreak.x) <= 1 && Math.abs(y - clickStreak.y) <= 1;
    clickStreak.count = sameSpot && now - clickStreak.at < 600 ? clickStreak.count + 1 : 1;
    clickStreak.at = now;
    clickStreak.x = x;
    clickStreak.y = y;
    if (clickStreak.count >= 2) {
      const phase = (clickStreak.count - 2) % 3;
      const row = transcriptRow(y);
      if (phase === 2 || row === null) return; // quad-click: no selection, no toggle
      const fr = tui.painted;
      if (!fr) return;
      const winBase2 = fr.scrollTop - fr.winOffset;
      const winIdx = row - winBase2;
      if (winIdx < 0 || winIdx >= fr.rows.length) return;
      const cells = rowCells(fr.rows[winIdx].segs);
      if (phase === 0) {
        const w = wordRangeAt(cells, transcriptCol(x, row));
        if (!w) return;
        tui.selA = { row, col: w.from };
        tui.selB = { row, col: w.to };
      } else {
        const width = cells.start.length;
        if (!width) return;
        tui.selA = { row, col: 0 };
        tui.selB = { row, col: width - 1 };
      }
      syncPaint();
      return;
    }
    onClick(x, y);
  }

  async function copySelection() {
    if (!tui.selA || !tui.selB) return;
    const fr = tui.painted;
    if (!fr) return;
    // selection rows are ABSOLUTE; the window base shifts the built slice
    const winBase = fr.scrollTop - fr.winOffset;
    const selA2 = { row: tui.selA!.row - winBase, col: tui.selA!.col };
    const selB2 = { row: tui.selB!.row - winBase, col: tui.selB!.col };
    const text = extractSelection(fr.rows.map((r) => r.segs), selA2, selB2);
    if (!text) return;
    await copyText(text);
  }

  /**
   * The one copy path for transcript and input alike: same clipboard probes,
   * same status-bar confirmation on success or failure. Two callers used to
   * report two different messages ("copied N chars…" vs bare "copied") through
   * two different code paths.
   *
   * Every `void copyText(...)` call site relies on this never rejecting —
   * clipWrite failures are reported via the flash message, not thrown.
   */
  async function copyText(text: string): Promise<void> {
    if (!text) return;
    try {
      const okd = await clipWrite(text, term);
      const lines = text.split("\n").length;
      flash(okd ? `copied ${text.length} chars${lines > 1 ? ` (${lines} lines)` : ""}` : "copy failed — no clipboard tool");
    } catch {
      flash("copy failed — clipboard error");
    }
  }

  /**
   * The per-message ops wizard, opened by clicking a transcript [N] marker.
   * fork cuts the session at this marker (reuses /fork), copy puts the message
   * body on the clipboard, revert hides this message and everything after it
   * from the context window via a ctx delete op — reversible with /undo, seqs
   * preserved (the user's choice over a destructive truncate).
   */
  async function markerOps(seq: number) {
    if (!state.sessionId) return;
    try {
      const msg = getMessage(state.sessionId, seq);
      if (!msg) {
        flash(`no message [${seq}]`);
        return;
      }
      const body = (msg.content ?? "").replace(/\s+/g, " ").slice(0, 60);
      const answer = await wizard.ask(`[${seq}] ${msg.role} — ${body || "(no text)"}`, [
        {
          key: "op",
          label: "operation",
          kind: "select",
          options: [
            { value: "fork", label: "fork — cut the session here (new session from [N])" },
            { value: "copy", label: "copy — message body to clipboard" },
            { value: "delete", label: "delete — hide only [N] from context" },
            { value: "revert", label: "revert — hide [N] and everything after from context" },
          ],
        },
      ]);
      const op = answer?.op;
      if (!op) return;
      if (op === "fork") {
        // /fork N keeps messages through [N] (forkSession deletes seq > cap), so
        // cutting "from [N]" passes the marker's own seq — the fork opens at [N]
        const fork = forkSession(state.sessionId, seq);
        flash(fork ? `forked -> ${fork.id}` : "fork failed");
      } else if (op === "copy") {
        await copyText(msg.content ?? "");
      } else if (op === "delete") {
        // hide ONLY this message — unlike revert, which hides [N] and everything
        // after it. Same view op (a delete), same /undo restore, same seq.
        applyViewOps(state.sessionId, [{ kind: "delete", ids: [seq] }], `delete [${seq}]`);
        void import("../context/view.ts").then((m) => m.dropViewCache(state.sessionId!)).catch(() => {});
        touchSeq(seq);
        refresh();
        flash(`deleted — hid [${seq}] from context (/undo restores)`);
      } else if (op === "revert") {
        // hide this message + all later ones: a single delete op over the seq
        // range. The view projection (not the transcript) drops them, so the
        // model stops seeing them; /undo restores. Storage stays append-only.
        const msgs = allMessagesLite(state.sessionId);
        const ids = msgs.filter((m) => m.seq >= seq).map((m) => m.seq);
        if (!ids.length) {
          flash("nothing to revert");
          return;
        }
        applyViewOps(state.sessionId, [{ kind: "delete", ids }], `revert [${seq}]..[${ids[ids.length - 1]}]`);
        // the projection cache must not survive the surgery
        void import("../context/view.ts").then((m) => m.dropViewCache(state.sessionId!)).catch(() => {});
        // force the hidden nodes to re-render (they now show as dimmed/summarized)
        for (const id of ids) touchSeq(id);
        refresh();
        flash(`reverted — hid [${seq}]..[${ids[ids.length - 1]}] from context (/undo restores)`);
      }
    } catch (e) {
      flash(`marker op failed: ${(e as Error)?.message ?? String(e)}`);
    }
  }


  /** Everything waiting to send, oldest first, as dock rows.
   *
   * Queued next-turn messages, then steers parked for the running turn's next
   * step boundary. Both stay painted above the input until they are actually
   * sent: a queued row vanishes when drainQueue dispatches it, a steering row
   * when the turn's drainSteer consumes it — the same moment its `steered`
   * event lands in the transcript. One helper for paint() and onClick() so the
   * hit-test can never disagree with the pixels about how many rows these are.
   */
  function pendingLines(): string[] {
    const lines = queued.map((q, i) => `queued ${i + 1}/${queued.length}: ${oneLine(q.raw)}`);
    const steers = state.sessionId ? (state.config?.ownerDaemon ? remoteSteers : peekSteer(state.sessionId)) : [];
    steers.forEach((s, i) => lines.push(`steering ${i + 1}/${steers.length}: ${oneLine(s)}`));
    return lines;
  }

  function oneLine(s: string): string {
    return s.replace(/\s+/g, " ").trim() || "(whitespace)";
  }

  /**
   * Text of the code-fence block containing the clicked window row, or null
   * when that row is not fence content. Walks OUTWARD from the click across
   * the contiguous gutter/continuation run — a fence split across streamed
   * assistant chunks spans items, so the walk is per-item (the painted source's
   * rowsAt, cached for the walk), not per-window: the block may extend past the
   * visible slice. Conventions (gutter seg shape, tints) live in
   * markdown.ts's classifiers; this side only walks.
   */
  function codeBlockAround(winIdx: number): string | null {
    const fr = tui.painted;
    const src = tui.paintedSource;
    if (!fr || !src) return null;
    const k0 = fr.owner[winIdx];
    const i0 = src.indexOfKey(k0);
    if (i0 < 0) return null;
    let first = winIdx;
    while (first > 0 && fr.owner[first - 1] === k0) first--;
    const w = fr.contentWidth;
    const r0 = winIdx - first; // click row within its item's rendered rows
    const isCode = (segs: Row["segs"]): boolean => {
      try {
        return codeGutterRow(segs) || codeContRow(segs);
      } catch {
        return false;
      }
    };
    const cache = new Map<number, Row[]>();
    const rowsOf = (i: number): Row[] => {
      let rows = cache.get(i);
      if (!rows) {
        rows = src.rowsAt(i, w);
        cache.set(i, rows);
      }
      return rows;
    };
    if (!isCode(rowsOf(i0)[r0]?.segs ?? [])) return null;
    const picked = new Set<string>();
    // upward
    let i = i0;
    let r = r0;
    for (;;) {
      const rows = rowsOf(i);
      while (r >= 0 && isCode(rows[r].segs)) {
        picked.add(`${i}:${r}`);
        r--;
      }
      if (r >= 0 || i === 0) break;
      const prev = rowsOf(i - 1);
      r = prev.length - 1;
      if (r < 0 || !isCode(prev[r].segs)) break;
      i--;
    }
    // downward
    i = i0;
    r = r0;
    for (;;) {
      const rows = rowsOf(i);
      while (r < rows.length && isCode(rows[r].segs)) {
        picked.add(`${i}:${r}`);
        r++;
      }
      if (r < rows.length || i === src.length - 1) break;
      const next = rowsOf(i + 1);
      r = 0;
      if (!isCode(next[0]?.segs ?? [])) break;
      i++;
    }
    const keys = [...picked].map((k) => k.split(":").map(Number) as [number, number]);
    keys.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const lines = keys.map(([ci, cr]) => {
      let t = rowsOf(ci)[cr].segs.map((sg) => sg.t).join("");
      if (t.startsWith("\u2502")) t = t.slice(1).replace(/^ /, ""); // gutter bar + padding
      return t;
    });
    return lines.join("\n");
  }

  function onClick(x: number, y: number) {
    const vh = viewportH();
    const { inputTop } = dockGeom();
    // floating command output dies on click, same as a keypress — and the
    // click is consumed by the dismissal, never also toggling whatever
    // transcript row the overlay was painted over
    const dismissedCmd = !!tui.cmdOut;
    if (tui.cmdOut) {
      tui.cmdOut = null;
      bumpCmdOut();
    }

    // queued/steering rows are painted over the transcript but belong to the
    // dock — same geometry paint() uses (see dockFloats), or clicks reach
    // through to the transcript item underneath and flip it. Consumed, not
    // acted on: withdrawing an arbitrary row would be a new behavior, the
    // toggle is a bug.
    const { queueH: qRows } = dockFloats();
    if (qRows && y >= inputTop - qRows && y < inputTop) return;

    // hint popup rows float above the input box (and any pending rows) — same
    // row budget paint() uses, or the hit-test disagrees with the pixels
    const hints = hintText(Math.max(1, inputTop - qRows - 1));
    if (hints.active && hints.rows.length) {
      const hTop = inputTop - qRows - hints.rows.length;
      if (y >= hTop && y < inputTop) {
        const idx = (hints.start ?? 0) + (y - hTop);
        const target = hints.matches?.[idx];
        if (target) {
          // an argument already being typed makes this row informational: its
          // syntax line must not rewrite the input and eat the argument
          // (submit() avoids the same rewrite for the same reason)
          if (!display().includes(" ")) {
            chsSet(target.usage ? `${target.name} ` : target.name);
            tui.hintSel = 0;
          }
        }
        return;
      }
    }

    // inside the input box: place the cursor
    if (y >= inputTop && y < tui.H - 1) {
      const g = dockGeom();
      const vr = g.layout.rows[g.firstShown + (y - inputTop)];
      if (!vr) return;
      const targetW = Math.max(0, x - 3) + vr.startCol;
      const line = g.layout.logical[vr.logical];
      const idx = tui.inputMod.indexAtWidth(line, targetW);
      tui.cur = Math.min(g.layout.lineStarts[vr.logical] + idx, tui.buf.length);
      tui.inputMod.bumpRev(); // caret moved -> layout/caret recompute is a no-op but keep rev honest
      bumpBuf();
      return;
    }

    // transcript: map row -> owning item. Unreachable behind a dismissed
    // overlay (see above): without the guard the same click both cleared the
    // float and flipped something it never touched.
    if (dismissedCmd) return;
    const fr = tui.painted;
    if (!fr) return;
    const row = y + fr.scrollTop;
    if (y >= vh || row < 0 || row >= fr.total) return;
    const winBase = fr.scrollTop - fr.winOffset;
    const winIdx = row - winBase;
    if (winIdx < 0 || winIdx >= fr.owner.length) return;
    const it = tui.paintedSource?.itemByKey(fr.owner[winIdx]);
    // a streaming tail row owns no item yet (owner -1) but carries a predicted
    // streamSeq — its [N] marker is still clickable, opening the same ops wizard
    // (the wizard's ops read the settled node once the turn lands it)
    if (!it) {
      if (fr.owner[winIdx] === -1 && tui.streamSeq > 0 && x < MARKER_W(tui.streamSeq)) {
        void markerOps(tui.streamSeq);
      }
      return;
    }
    // a click on the leading [N] marker chip opens the per-message ops wizard
    // (fork / copy / revert). The hit must be the item's FIRST row AND inside
    // the exact `[N]` span. A tool body (markerCont) paints no chip, so it has
    // no hit region at all — that is the 'the line after the marker is also
    // clickable' report: the body was tested against its shared seq.
    const isFirstRowOfItem = winIdx === 0 || fr.owner[winIdx - 1] !== fr.owner[winIdx];
    if (isFirstRowOfItem && it.seq !== undefined && !it.markerCont && x >= 0 && x < MARKER_W(it.seq)) {
      void markerOps(it.seq);
      return;
    }
    // single click on a code-fence row copies the whole block — the gesture
    // users reach for on a command they want to run. Double/triple clicks
    // took the word/line gestures earlier; clicks on non-code rows still
    // toggle the item below.
    const blockText = codeBlockAround(winIdx);
    if (blockText !== null) {
      void copyText(blockText);
      return;
    }
    // a toolhead whose input already fits has nothing to reveal: a click is
    // ignored rather than folding a line that is identical expanded
    if (it.kind === "toolhead" && !it.expanded && toolInputFits(it)) return;
    toggleExpand(it);
  }

  function isExpanded(it: Item): boolean {
    return !!it.expanded;
  }

  // ---- painting ----
  interface Row {
    segs: Seg[];
    /** background fill style for the whole row (0 = default) — tool rows use
     *  the theme's toolBg so calls read as one block in the transcript */
    bg?: number;
  }
  // span is the item's non-blank edge span, computed once at fill — countRows
  // asks for it for EVERY item on EVERY frame (twice with the scrollbar), and
  // rescanning the row arrays there was the O(nodes) render cost on long sessions
  // per (item, width): computeFrame counts at W and counts AGAIN at W-2 when
  // the scrollbar shows, so one width per item thrashed the cache — every
  // frame re-rendered ALL items at W (evicting W-2), then all at W-2
  // (evicting W): 60ms+ of pure re-render per scroll tick on a long session.
  // Nested by width keeps both warm; the prune sweep walks the outer (item)
  // keys and stays correct, and the clear()s are whole-map as before.
  const lineCache = new Map<number, Map<number, { rev: number; rows: Row[]; hl: number; span: [number, number]; visible: Row[] }>>();
  // A cap change re-wraps settled tool bodies: drop the memo and re-ask counts.
  onTuiCapsChange(() => {
    lineCache.clear();
    bumpItems();
  });
  /** Outer (item) keys kept warm. A viewport is far smaller; this only stops an
   *  hours-long sweep through history from pinning every row it ever painted. */
  const LINE_CACHE_MAX_ITEMS = 384;

  function itemStyle(kind: ItemKind): Partial<Seg> {
    switch (kind) {
      case "user":
        return { fg: C.user };
      case "toolhead":
        return { fg: C.tool };
      case "toolbody":
        return { fg: C.chrome };
      case "error":
        return { fg: C.error };
      case "info":
        return { fg: C.info };
      default:
        return {};
    }
  }

  /**
   * Word-level diff of a paired -/+ line pair. The `+` line shows additions
   * tinted; the `-` line deletions. Lines with no shared words (a full rewrite)
   * degrade to whole-line coloring via the caller's diffSegs check.
   */
  function wordDiffSegs(line: string, other: string): Seg[] | null {
    const isAdd = line.startsWith("+");
    const marker = line[0];
    const body = line.slice(1);
    const otherBody = other.slice(1);
    const d = wordDiff(otherBody, body);
    const segs = isAdd ? d.add : d.del;
    // tinted segs present, and the change is not the entire line: a full-line
    // change reads better as the plain red/green of diffSegs
    const tinted = segs.filter((s) => s.fg);
    const tintedChars = tinted.reduce((n, s) => n + s.t.length, 0);
    if (!tinted.length || tintedChars >= body.length * 0.8) return null;
    const out: Seg[] = [{ t: marker }];
    out.push(...segs);
    return out;
  }

  /** a line that opens or continues a JSON value — strings, braces, or keys */
  function looksLikeJson(line: string): boolean {
    const t = line.trim();
    return /^[{[}"]/.test(t) || /^"[^"]*"\s*:/.test(t) || /^\d+[},{]/.test(t);
  }

  /**
   * Tag an item's rows with the leading [N] gutter marker. The marker is a
   * fixed-width chip `[N]` stamped by the paint loop in COLUMN 0 — outside the
   * content margin — so it hugs the very-left edge. Only the FIRST row carries
   * the chip; continuation rows carry `{ indent: 0 }` and start at the usual
   * left margin, so they may use the full width (the wrap hangs under the chip
   * via `firstReserve` in itemRows).
   */
  const MARKER_W = (seq: number) => `[${seq}]`.length;
  /**
   * The seq whose CHIP this item paints, or undefined if it paints none.
   *
   * A tool body carries the head's seq (they are one message) but sets
   * `markerCont`, so it never draws a chip and must reserve NO gutter. Keying
   * geometry off `it.seq` treated the body as marked: its wrap reserved a
   * gutter it does not have and its selection landed a chip-width right of the
   * text. One predicate, so paint, wrap and hit-test agree.
   */
  const rowSeq = (it: Item): number | undefined => (it.seq !== undefined && !it.markerCont ? it.seq : undefined);
  function withMarker(rows: Row[], seq: number, continuation = false): Row[] {
    // the chip label is EXACTLY `[N]` — the background spans the brackets and
    // digits, never a trailing space. The gap after it is uncolored (added by
    // the paint loop), so no stray bg cell follows the marker.
    const label = `[${seq}]`;
    const chip = { label, bg: C.markerBg ?? C.accent, fg: C.barBg, w: label.length };
    // continuation rows align to the usual left margin — the marker only occupies
    // a small part of line 1, wrapped lines do NOT indent under it
    const cont = { indent: 0 };
    // a continuation (a tool's body behind its head) never repeats the marker
    if (continuation) return rows.map((r) => ({ ...r, marker: cont }));
    return rows.map((r, i) => ({ ...r, marker: i === 0 ? chip : cont }));
  }

  /**
   * Render one item's rows at width `w` with NO memo read. The memo lives in
   * `itemRows`; counting calls this directly so a count never depends on a
   * rendering cache entry being fresh.
   */
  function buildItemRows(it: Item, w: number): { rows: Row[]; span: [number, number]; visible: Row[] } {
    // ONLY the item's first visual row carries the [N] chip; continuation rows
    // start at the usual left margin (see withMarker / stampTranscript). So only
    // the first wrap gives up the chip's gutter — everything after it wraps at
    // the full width. Wrapping the whole item at the narrow width left every
    // continuation row short by the marker's width.
    //
    // A tool BODY is markerCont: it shares the head's seq but never paints a
    // chip, so it must reserve NO gutter.
    const seq = rowSeq(it);
    const firstW = contentWidth(w, seq);
    let firstLine = seq !== undefined;
    /** options for the next wrap call: the chip's gutter when that call opens
     *  the item, nothing for continuation content */
    const firstOpts = (): { firstReserve: number } | undefined => {
      if (!firstLine) return undefined;
      firstLine = false;
      return { firstReserve: w - firstW };
    };
    let rows: Row[];
    if (it.kind === "md") {
      // no trailing blank: spacing between items is buildRows' job
      rows = [];
      let mlines = renderMarkdown(it.text, undefined, w);
      // a table is composed as one unit at the given width; when the message
      // OPENS with one, its frame is the chip row and only fits the narrow
      // budget — compose the message at that width instead of shredding it
      if (firstLine && mlines.length && /^[┌├│└]/.test(mlines[0][0]?.t ?? "")) mlines = renderMarkdown(it.text, undefined, firstW);
      for (const mline of mlines) rows.push(...wrapCodeAware(mline, w, firstOpts()).map((segs) => ({ segs })));
    } else if (it.ephemeral) {
      // Ephemeral notice: a boxed, uniformly-colored block that dies on the
      // next keypress/click. The box keeps it physically separate from the
      // transcript it floats over (it used to render as a bare info line,
      // blending into neighboring md rows); one style id for every line keeps
      // it uniform instead of inheriting whatever colors it wrapped.
      // WRAP, never clip. A plugin error names the region and then says why, and
      // the why is at the END of the string: clipW threw it away, so the one
      // message that explains a broken panel arrived truncated to
      // "undefined is not an".
      //
      // `inner` is the width BETWEEN the border glyphs, so a content row is
      // `│ ` + text + ` │` where the text budget is inner - 2. The old row
      // was inner + 4 wide against a border of inner + 2 — the box was two
      // columns wider than its own top and bottom edges, which is why the
      // border looked decorative rather than containing anything.
      const inner = Math.max(8, w - 4);
      const textW = Math.max(1, inner - 2);
      // SOLID box: every row sets row.bg so the transcript region fillRows the
      // full width BEFORE stamping (segs-level bg only covers the glyph cells;
      // the margins around the box stayed default)
      const boxFill = (segs: Seg[]): { segs: Seg[]; bg: number } => ({ segs, bg: S.barBgRow });
      rows = [boxFill([{ t: `╭${"─".repeat(inner)}╮`, fg: C.info, bg: C.barBg }])];
      for (const src of it.text.split("\n")) {
        // an empty source line still gets a row, so a multi-paragraph message
        // keeps its shape instead of collapsing into one run
        for (const part of src.trim() ? wrapText(src, textW) : [""]) {
          const pad = " ".repeat(Math.max(0, textW - Bun.stringWidth(part)));
          rows.push(boxFill([{ t: `│ ${part}${pad} │`, fg: C.info, bg: C.barBg }]));
        }
      }
      rows.push(boxFill([{ t: `╰${"─".repeat(inner)}╯`, fg: C.info, bg: C.barBg }]));
    } else if (it.kind === "think") {
      if (it.expanded) {
        // the "▾ thinking" header IS the first row (and the chip row), so the
        // body behind it is all continuation content: full width
        const body = thinkRows(it, w);
        rows = [{ segs: [{ t: "▾ thinking", fg: C.think }] }, ...body];
        if (!rows[rows.length - 1].segs.length) rows.pop(); // empty body: wrap emits one [[]] caret row
      } else {
        // collapsed count rides the kernel's bookkeeping when the kernel is
        // warm (mid-stream); cold, one split pays for it — same as before
        const e = thinkKernels.get(it.k);
        const words = e && e.fed === it.text.length ? e.words : it.text.trim() ? it.text.trim().split(/\s+/).length : 0;
        rows = [{ segs: [{ t: `▸ thinking (${words} words)`, fg: C.think }] }];
      }
    } else if (it.kind === "toolhead" && (it.detail || it.argsRaw !== undefined)) {
      // a tool call whose input overflowed the head line: collapsed shows the
      // one-liner with a leading arrow (like thinking/output) plus a hint, so
      // the affordance is visible without reading to the end of the line;
      // expanded wraps the FULL input across the whole screen width instead of
      // stopping at 60 chars
      if (it.expanded) {
        fillDetail(it);
        rows = wrapSegs([{ t: `▾ ${it.text}`, fg: C.tool }], w, undefined, firstOpts()).map((segs) => ({ segs }));
        rows.push(...wrapSegs([{ t: `  ${it.detail ?? ""}`, fg: C.chrome }], w).map((segs) => ({ segs })));
      } else {
        rows = [
          {
            segs: [
              { t: "▸ ", fg: C.chrome },
              { t: it.text, fg: C.tool },
              // a one-line input that already fits collapses to the same
              // pixels expanded — folding it would be a no-op surprise
              ...(toolInputFits(it) ? [] : [{ t: " · input", fg: C.chrome }]),
            ],
          },
        ];
      }
    } else if (it.kind === "toolbody") {
      if (!it.toolResult) {
        // info lines that borrow the muted style (welcome, hints) — no arrow, no ↳
        rows = wrapSegs([{ t: it.text, ...itemStyle(it.kind) }], w).map((segs) => ({ segs }));
      } else if (it.expanded) {
        // full output: real lines, no ⏎ one-lining, no ↳ prefix. Rich mode
        // paints unified-diff/git markers in their own colors.
        rows = [];
        if (it.mdBody) {
          // markdown body (todo task lists): through the md parser so
          // task-list syntax renders as status marks, not punctuation
          for (const mline of renderMarkdown(it.text, undefined, w)) rows.push(...wrapCodeAware(mline, w).map((segs) => ({ segs })));
        } else {
          const lines = it.text.split("\n");
          // Pair each -/+ run so rich mode can word-diff INSIDE changed lines:
          // pairOf[i] is the index of the line this one is paired with.
          const pairOf = new Map<number, number>();
          for (let li = 0; li + 1 < lines.length; li++) {
            if (/^-/.test(lines[li]) && /^\+/.test(lines[li + 1]) && !/^---/.test(lines[li]) && !/^\+\+\+/.test(lines[li + 1])) {
              pairOf.set(li, li + 1);
              pairOf.set(li + 1, li);
              li++;
            }
          }
          for (let li = 0; li < lines.length; li++) {
            let colored: Seg[] | null;
            {
              const line = lines[li];
              const paired = pairOf.has(li) ? wordDiffSegs(line, lines[pairOf.get(li)!]) : null;
              // word-diff (partial change) beats whole-line diff coloring;
              // then ANSI passthrough, then the structural tints
              colored = paired ?? ansiSegs(line);
              const plain = colored.length === 1 && !colored[0].fg && !colored[0].bold && !colored[0].italic && !colored[0].strike;
              if (plain) {
                colored =
                  diffSegs(line) ??
                  statusSegs(line) ??
                  pathSegs(line) ??
                  (looksLikeJson(line) ? jsonSegs(line) : null);
              }
            }
            const segs = colored ? [{ t: "  ", fg: C.chrome }, ...colored] : [{ t: `  ${lines[li]}`, ...itemStyle(it.kind) }];
            rows.push(...wrapSegs(segs, w).map((segs) => ({ segs })));
          }
        }
      } else {
        // collapsed: one arrow line, like thinking — no partial preview
        const chars = it.text.length;
        const lines = it.text.split("\n").length;
        rows = [
          {
            segs: [
              { t: `  ▸ output (${lines > 1 ? `${lines} lines` : `${chars} chars`})`, fg: C.chrome },
              // Say when the model read an EXCERPT of this row: otherwise a reply
              // that ignored the middle of a long output looks like a model
              // failure rather than the display budget it actually was.
              ...(it.truncated ? [{ t: " · model saw an excerpt", fg: C.chrome }] : []),
            ],
          },
        ];
      }
    } else {
      rows = wrapSegs([{ t: it.text, ...itemStyle(it.kind) }], w, undefined, firstOpts()).map((segs) => ({ segs }));
    }
    if (rowSeq(it) !== undefined) rows = withMarker(rows, rowSeq(it)!, it.markerCont);
    // Bake the tool-block background into the cached rows ONCE, at build time.
    // frameInput().renderItem used to clone EVERY visible row on EVERY frame
    // just to stamp this; the rows are read-only once handed to layout, so the
    // cache can carry the background and renderItem returns a plain slice.
    // lineCache is cleared by initStyles' callers on every theme and resize
    // (rethemeIfNeeded / doResize), so a stale style id cannot survive a switch.
    if (it.kind === "toolhead" || it.toolResult) {
      for (const r of rows) r.bg = S.toolBgRow;
    }
    // Hidden (reverted) nodes are filtered out of the display projection, so they
    // never reach here — no dimming needed; they disappear entirely like the ctx
    // tool hides them.
    const span = itemEdgeSpan(rows);
    return { rows, span, visible: rows.slice(span[0], span[1]) };
  }

  /**
   * The cached render path: one entry per (item, width), valid while the item's
   * revision and the highlight generation hold. The exact slice renderItem hands
   * layout is memoized alongside the whole item, so a cache-hit frame returns
   * this array (and its Row objects) as-is.
   */
  function itemRows(it: Item, w: number): { rows: Row[]; span: [number, number]; visible: Row[] } {
    const perWidth = lineCache.get(it.k);
    const cached = perWidth?.get(w);
    const rev = revs.get(it.k) ?? 0;
    const hl = highlightVersion();
    if (cached && cached.rev === rev && cached.hl === hl) {
      // LRU touch: delete+set refreshes Map iteration order so the eviction
      // scan below (oldest-first) drops the width not used the longest
      perWidth!.delete(w);
      perWidth!.set(w, cached);
      // the outer map is LRU too: a hit means this item was just used, so it
      // must move behind everything the prune has not seen in longer
      lineCache.delete(it.k);
      lineCache.set(it.k, perWidth!);
      return cached;
    }
    const entry = buildItemRows(it, w);
    const stored = { ...entry, rev, hl };
    let pw = lineCache.get(it.k);
    if (!pw) {
      pw = new Map();
    } else {
      lineCache.delete(it.k);
    }
    lineCache.set(it.k, pw);
    pw.set(w, stored);
    // Cap widths per item: every terminal resize (and the scrollbar's W/W-2
    // dual pass) used to add a FULL set of wrapped rows per width and keep it
    // forever — on a long session that was hundreds of MB of stale Row/Seg
    // objects. Two warm (current + scrollbar partner), everything else evicted
    // oldest-first; re-wrap on a re-widened window costs one pass, same as a
    // cache-cold frame.
    while (pw.size > 2) {
      const oldest = pw.keys().next().value;
      if (oldest === undefined) break;
      pw.delete(oldest);
    }
    pruneLineCache();
    return stored;
  }

  /**
   * Bound the outer row cache. Live overlay items and chrome are painted every
   * frame, so evicting them would only rebuild the same rows on the next paint;
   * they are exempt. A settled item's rows are safe to drop — the transcript
   * source re-materializes them on demand — and forgetting its display item
   * keeps the materialized cache in step with the rows that actually exist.
   */
  function pruneLineCache(): void {
    if (lineCache.size <= LINE_CACHE_MAX_ITEMS) return;
    const exempt = new Set<number>(chromeKeys());
    for (const it of tui.items) exempt.add(it.k);
    for (const k of lineCache.keys()) {
      if (lineCache.size <= LINE_CACHE_MAX_ITEMS) break;
      if (exempt.has(k)) continue;
      lineCache.delete(k);
      transcript.forgetItem(k);
    }
  }

  /**
   * Cheap count for layout's pass 1 when the render cache cannot be trusted:
   * render the item transiently and measure its edge-stripped span. Counting
   * through `itemRows` would let a stale cache entry under-report after an
   * expansion the source invalidated but no per-item revision recorded.
   */
  const countItemTransient = (it: Item, w: number): number => {
    const [a, b] = itemEdgeSpan(buildItemRows(it, w).rows);
    return b - a;
  };



  function clampScroll() {
    tui.scrollTop = Math.max(0, Math.min(tui.scrollTop, Math.max(0, totalRows() - viewportH())));
  }

  /**
   * Incremental stream rendering — delegated to the rows kernel
   * (src/tui/rows.ts), golden-pinned byte-identical to the previous
   * streamCache implementation. The kernel splits settled (rendered once)
   * from tail (re-rendered per feed) and reuses wrapped lines except the
   * final visual line, so a long response costs O(delta + one line) per
   * delta instead of O(everything so far) — measured ~2.7x on a 100KB
   * no-newline stream, and the gap grows with response length.
   */
  // one kernel per width: computeFrame assembles at W and again at W-2 when
  // the scrollbar shows, so alternating widths would thrash a single kernel
  // into a full rebuild every frame
  const streamKernels = new Map<
    number,
    {
      len: number;
      text: string;
      k: import("./rows.ts").StreamRows;
      /** memo of the marker pass; see streamRows. Keyed on seq + fed char count. */
      marked?: Row[];
      markedSeq?: number;
      markedChars?: number;
    }
  >();

  /**
   * Incremental kernels for EXPANDED think bodies, keyed by item key: a
   * streaming think delta used to `touch` the item and re-wrap its WHOLE
   * text on the next frame (O(size) per delta — the last think chunk cost
   * as much as the whole transcript). The kernel feeds only the delta;
   * shrink or width change resets it. `words` rides along so the collapsed
   * header's count is incremental too — no full-text split per frame.
   */
  const thinkKernels = new Map<number, { w: number; fed: number; k: import("./rows.ts").PlainRows; words: number; endsSpace: boolean }>();

  function thinkRows(it: Item, w: number): Row[] {
    let e = thinkKernels.get(it.k);
    if (!e || e.w !== w || e.fed > it.text.length) {
      e = { w, fed: 0, k: createPlainRows(w, { fg: C.think }), words: 0, endsSpace: true };
      thinkKernels.set(it.k, e);
      if (thinkKernels.size > 8) {
        // items are re-minted on refresh(); drop kernels nothing points at
        const live = new Set(tui.items.map((i) => i.k));
        for (const key of thinkKernels.keys()) if (!live.has(key)) thinkKernels.delete(key);
      }
    }
    if (it.text.length > e.fed) {
      const delta = it.text.slice(e.fed);
      // incremental word count: a word is a maximal non-space run
      let words = e.words;
      let inWord = !e.endsSpace;
      for (const ch of delta) {
        const sp = /\s/.test(ch);
        if (!sp && !inWord) words++;
        inWord = !sp;
      }
      e.words = words;
      e.endsSpace = /\s/.test(delta[delta.length - 1] ?? " ");
      e.k.feed(delta);
      e.fed = it.text.length;
    }
    return e.k.rows as Row[];
  }

  function streamRows(text: string, w: number): Row[] {
    const entry = streamKernel(text, w);
    const rows = entry.k.rows as Row[];
    if (tui.streamSeq <= 0) return rows;
    // The streaming tail predicts its eventual seq (see streamSeq) so its [N]
    // marker renders live like every settled item, not just after the turn ends.
    //
    // Memoized on the FED CHARACTER COUNT — not the row count. `allRows()`
    // rebuilds the tail's Row objects on every call, so text can grow while the
    // visual row count stays the same (a word growing inside its last line), and
    // a row-count key would then serve the previous text. `entry.len` is exactly
    // the kernel's input, so an unchanged value means unchanged rows.
    //
    // Why this matters at all: `withMarker` clones EVERY row, and `assemble`
    // calls `renderStream` once per frame while the tail is open. A 1500-row
    // streamed answer re-cloned 1500 rows per frame for a label only row 0
    // carries (measured 0.48 ms/frame and 4500 allocations -> 0.002 ms and 0).
    if (entry.marked && entry.markedSeq === tui.streamSeq && entry.markedChars === entry.len) return entry.marked;
    const marked = withMarker(rows, tui.streamSeq);
    entry.marked = marked;
    entry.markedSeq = tui.streamSeq;
    entry.markedChars = entry.len;
    return marked;
  }

  /**
   * Row COUNT of the streaming tail, with no marker pass.
   *
   * `withMarker` only annotates existing rows — it never adds or removes one —
   * so the count is the kernel's own length. Counting through `streamRows` was
   * cloning the entire tail just to read `.length`, once for the frame's width
   * and again for the scrollbar's W-2.
   */
  function countStreamRows(text: string, w: number): number {
    return (streamKernel(text, w).k.rows as Row[]).length;
  }

  /** The kernel for this text at this width, fed up to date. Shared by render and count. */
  function streamKernel(text: string, w: number) {
    // Only the tail's FIRST row wears the predicted [N] chip; the kernel hangs
    // that one line under the chip's gutter and wraps every continuation line
    // at the full width. Key by the chip-row width (as before), so a seq change
    // that moves the chip still forces a re-render.
    const firstW = contentWidth(w, tui.streamSeq > 0 ? tui.streamSeq : undefined);
    let entry = streamKernels.get(firstW);
    // A SHRINK or a divergence inside the fed prefix means a rewind — a new
    // message reusing this width's kernel after the old one settled (see
    // isStreamRewind). The kernel's accumulated state is invalid then; start
    // fresh. `entry.text` is the text AS FED, the only correct comparison.
    if (!entry || isStreamRewind(entry.text, text)) {
      entry = { len: 0, text: "", k: createStreamRows(w, { firstReserve: w - firstW }) };
      streamKernels.set(firstW, entry);
      if (streamKernels.size > 4) streamKernels.clear(); // widths are W and W-2; bound anyway
    }
    if (text.length > entry.len) {
      entry.k.feed(text.slice(entry.len));
      entry.len = text.length;
      entry.text = text;
    }
    return entry;
  }

  /** total transcript rows: the painted frame's count, or a one-off compute
   *  when no frame is up yet (scroll keys can fire before the first paint) */
  function totalRows(): number {
    if (tui.painted) return tui.painted.total;
    return computeFrame(frameInput()).total;
  }

  /**
   * The wrap width this frame's rows are built at, and whether the scrollbar
   * strip is reserved, decided from THIS frame's data.
   *
   * The old code keyed the decision off the previous frame's sbShowing, so
   * content sitting at the overflow boundary flipped the flag (and the wrap
   * width) every frame while streaming — the "scrollbar flickers and jumps"
   * bug. Two passes fix it: build at full width; only if that overflows do we
   * rebuild one column short and show the strip. The extra pass runs once on
   * the flip frame, not per frame.
   */
  // ---- frame: compute via layout.ts, keep as THE geometry of record ----
  /**
   * The frame ON SCREEN. paint() computes a fresh one each pass and stamps the
   * grid from it; every hit-test (click, scrub, select) reads THIS object —
   * never rebuilds. One source of truth, so a click can't drift off the pixels
   * the way separate recomputation allowed.
   */
  

  function frameInput(): FrameInput {
    const layout = tui.inputMod.inputLayout();
    const caret = tui.inputMod.caretPos(layout, tui.cur);
    // edge-stripped, the very same span the count reports — layout's spacing
    // contract is "count and paint agree", and they cannot drift apart while
    // both read this one span. The tool background is already baked in at build
    // time, so this returns the memoized slice itself: no per-frame Row cloning
    // (layout treats rows as read-only).
    const renderItem = (it: Item, w: number): Row[] => itemRows(it, w).visible;
    const countItem = (it: Item, w: number): number => {
      const [a, b] = itemRows(it, w).span;
      return b - a;
    };
    // Chrome (welcome/session-info) renders as VIRTUAL rows computed from state
    // — never stored, so a settled rebuild never has to decide whether to keep
    // it. The settled transcript is the lazy middle; the overlay is the live
    // tail. `overlaySources` drops an anchored stand-in the moment the settled
    // source knows its key.
    const chrome = chromeVisible() ? chromeItems() : [];
    const settled = concatSources([arrayItemSource(chrome, renderItem, countItem), transcript]);
    const source = overlaySources(settled, [arrayItemSource(tui.items, renderItem, countItem)]);
    return {
      W: tui.W,
      H: tui.H,
      scrollTop: tui.scrollTop,
      stick: tui.stick,
      scrollbar: SCROLLBAR,
      source,
      streamText: tui.streamText,
      renderStream: (text, w) => streamRows(text, w),
      countStream: (text, w) => countStreamRows(text, w),
      inputRows: layout.rows.length,
      caretRow: caret.visRow,
      INPUT_MAX_ROWS,
      pendingCount: pendingLines().length,
      // Pass 1's per-item row counts, reused across frames while no item's row
      // count has moved. Streaming bumps neither `countRev` path, so a token
      // costs the tail's count and nothing else — that is the whole point.
      countCache: { version: () => tui.countRev, at: countCache },
    };
  }

  /** Scroll-key arithmetic before a frame exists; matches computeFrame's vh. */
  function viewportH(): number {
    return viewportHeight(frameInput());
  }

  /**
   * Slash-command hints. `maxRows` is the vertical space actually available
   * above the dock — the window into the match list is sized by the hardware,
   * not by a fixed preset.
   */
  function hintText(maxRows = tui.H - 3): {
    rows: { text: string; sel: boolean }[];
    active: boolean;
    matches?: CommandSpec[];
    start?: number;
  } {
    const matches = hintMatches();
    if (!matches.length) return { rows: [], active: false };
    const d = display();
    // Once an argument is being typed the roster is not useful any more, but the
    // syntax for the command in hand is: show one line with its usage. The old
    // popup vanished at the first space, which is exactly when a user typing
    // `/delete <id> yes` most needs to be told what comes next.
    if (d.includes(" ")) {
      const c = matches[0];
      if (matches.length > 1 || !c.usage) return { rows: [], active: false };
      return {
        rows: [{ text: `${c.name} ${c.usage}  —  ${c.help ?? c.desc}`, sel: false }],
        active: true,
        matches: [c],
        start: 0,
      };
    }
    const win = Math.max(1, maxRows);
    const sel = Math.max(0, Math.min(matches.length - 1, tui.hintSel));
    const start = Math.max(0, Math.min(sel - win + 1, matches.length - win));
    return {
      rows: matches.slice(start, start + win).map((c, i) => ({
        text: `${(c.usage ? `${c.name} ${c.usage}` : c.name).padEnd(20)} ${c.desc}`,
        sel: start + i === sel,
      })),
      active: true,
      matches,
      start,
    };
  }

  /** Status bar info segments, least-important first (drop order). */
  function statusText(): string[] {
    try {
      // Context size is the provider's last report plus a chars/4 estimate of
      // the visible messages appended since (sessionContextTokens) — some
      // endpoints report only uncached input, so the raw report alone reads
      // far below what is actually on the wire. The in-turn live figure
      // (lastPromptTokens) is replaced by that combined view.
      const reported = state.sessionId ? sessionContextTokens(state.sessionId) : tui.lastPromptTokens;
      const info = lookupModel(state.provider.model);
      const k = (n: number) => `${Math.round(n / 1000)}k`;
      const ctx = reported
        ? `ctx ${Math.min(100, Math.round((reported / info.contextWindow) * 100))}% (${k(reported)}/${k(info.contextWindow)})`
        : "ctx —";
      const home = process.env.HOME ?? "";
      const cwdShort = home && state.cwd.startsWith(home) ? "~" + state.cwd.slice(home.length) : state.cwd;
      // session-cumulative prefix-cache hit rate, not the last call's — one
      // number answering "is caching actually working on this session". Shown
      // as soon as anything has been billed, including 0%: "no hits yet" and
      // "no telemetry" must not look alike, and there is no "no telemetry"
      // case here — an un-caching provider simply reports zero.
      const hit = cacheHit();
      const cache = hit.prompt > 0 ? ` · cache ${Math.round((hit.cached / hit.prompt) * 100)}%` : "";
      return [cwdShort, providerDisplayName(state), state.provider.model, `${ctx}${cache}`];
    } catch {
      return [state.cwd];
    }
  }

  /**
   * Revision the status caches key on.
   *
   * This used to be a second counter (`let statsRev = 0`) bumped beside the
   * `statsV` signal, on the theory that a cache key and a repaint trigger are
   * different things. They are not: both answer "has anything the status bar
   * shows changed?". Keeping two meant every writer had to remember BOTH, and
   * three did not — the `usage` event and `tool_end` bumped the cache key and
   * never notified the region, so the provider-reported ctx figure sat frozen
   * while the number it was derived from moved. One counter that BOTH
   * invalidates and notifies cannot drift by omission.
   *
   * `peek` on purpose: reading a signal inside a derive would subscribe the
   * caller, and the caller here is the cache, not a region.
   */
  const statsRev = (): number => statsV.peek();

  // stats involve a full log replay — cache per revision, never per frame
  
  
  function cachedStats(): string[] {
    // re-poll on an explicit revision bump, or on a timer only while a turn is
    // running (an idle session's log can't change under us)
    const stale = tui.busy && Date.now() - tui.lastStatsAt > 2_000;
    const rev = statsRev();
    if (tui.statsCacheRev !== rev || stale) {
      tui.statsCacheSegs = statusText();
      tui.statsCacheRev = rev;
      tui.lastStatsAt = Date.now();
    }
    return tui.statsCacheSegs;
  }
  

  /** config `statusBar` parsed once per revision — any stats bump refreshes it */
  
  
  function statusBarSlots(): string[] {
    const rev = statsRev();
    if (tui.statusBarCacheRev !== rev) {
      tui.statusBarCacheSlots = (state.config?.statusBar ?? "cwd provider model ctx").trim().split(/\s+/);
      tui.statusBarCacheRev = rev;
    }
    return tui.statusBarCacheSlots;
  }

  /** plugin `statusSegments` lookup; a throwing segment is dropped, warned once per name */
  const segWarned = new Set<string>();
  function pluginSegment(name: string): string | null {
    for (const p of activePlugins()) {
      const fn = p.statusSegments?.[name];
      if (!fn) continue;
      try {
        return fn();
      } catch (e) {
        if (!segWarned.has(name)) {
          segWarned.add(name);
          push("error", `statusSegment '${name}' (${p.name}) threw: ${(e as Error)?.message ?? e}`, { ephemeral: true });
        }
        return null;
      }
    }
    return null; // unknown slot: silently ignored, per the config doc
  }

  function elapsed(): string {
    if (!tui.startedAt) return "";
    const s = Math.floor((Date.now() - tui.startedAt) / 1000);
    return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m${s % 60}s`;
  }

  const S = {
    dim: 0,
    base: 0,
    accent: 0,
    ok: 0,
    err: 0,
    user: 0,
    tool: 0,
    info: 0,
    chromeOnBar: 0,
    inputFg: 0,
    hintDim: 0,
    hintSel: 0,
    inputBgRow: 0,
    barBgRow: 0,
    toolBgRow: 0,
    panelBgRow: 0,
    hintOnBase: 0,
    think: 0,
    sbThumb: 0,
    sbTrack: 0,
    overlayRow: 0,
    overlaySel: 0,
    prompt: 0,
    wizard: 0,
    cmd: 0,
    shell: 0,
    spin: 0,
    running: 0,
  };
  function initStyles() {
    S.base = screen.sgr({ fg: C.fg });
    S.dim = screen.sgr({ fg: C.chrome });
    S.accent = screen.sgr({ fg: C.accent });
    S.ok = screen.sgr({ fg: C.ok });
    S.err = screen.sgr({ fg: C.error });
    S.user = screen.sgr({ fg: C.user });
    S.tool = screen.sgr({ fg: C.tool });
    S.info = screen.sgr({ fg: C.info });
    S.spin = screen.sgr({ fg: C.spinnerFg ?? C.accent });
    S.running = screen.sgr({ fg: C.runningFg ?? C.tool });
    S.chromeOnBar = screen.sgr({ fg: C.chrome, bg: C.barBg });
    S.inputFg = screen.sgr({ fg: C.fg, bg: C.inputBg });
    S.hintDim = screen.sgr({ fg: C.hint, bg: C.barBg });
    S.hintSel = screen.sgr({ fg: C.hintSel, bg: C.barBg });
    S.inputBgRow = screen.sgr({ fg: C.fg, bg: C.inputBg });
    S.barBgRow = screen.sgr({ fg: C.fg, bg: C.barBg });
    S.toolBgRow = screen.sgr({ fg: C.fg, bg: C.toolBg });
    S.panelBgRow = screen.sgr({ fg: C.fg, bg: C.panelBg ?? C.toolBg }); // floating cmd-output panels
    S.hintOnBase = screen.sgr({ fg: C.hint }); // floats over the transcript's own background
    S.think = screen.sgr({ fg: C.think }); // thinking blocks: distinct from tool/toolbody
    S.sbThumb = screen.sgr({ bg: C.hint }); // theme's muted tone: visible on both bar and transcript
    // the gutter line the thumb rides — its own slot (see Theme.sbTrack):
    // barBg is near-black and vanished against the default background on
    // plain-text rows, showing only over toolBg/think fills
    S.sbTrack = screen.sgr({ bg: C.sbTrack ?? C.inputBg });
    S.overlayRow = screen.sgr({ fg: C.fg, bg: C.inputBg });
    S.overlaySel = screen.sgr({ fg: C.hintSel, bg: C.selBg });
    S.prompt = screen.sgr({ fg: C.prompt ?? C.accent }); // input-dock ❯ prefix
    S.wizard = screen.sgr({ fg: C.wizard ?? C.accent }); // same ❯ while a question is open
    S.cmd = screen.sgr({ fg: C.cmd ?? C.info, bg: C.inputBg }); // leading / of a slash command
    S.shell = screen.sgr({ fg: C.shell ?? C.ok, bg: C.inputBg }); // leading ! of a shell escape
  }

  /** shared dock geometry for paint + click mapping */
  
  function dockGeom() {
    const layout = tui.inputMod.inputLayout();
    const caret = tui.inputMod.caretPos(layout, tui.cur);
    const totalVis = layout.rows.length;
    const shownCount = tui.painted ? tui.painted.shownCount : dockRows(tui.H, totalVis, INPUT_MAX_ROWS);
    const inputTop = tui.H - 1 - shownCount;

    // The window (firstShown) follows the LIVE caret, not the painted frame's
    // stored value. The frame only rebuilds on the transcript's async push, so
    // between caret moves it holds a stale firstShown — which is why a tall
    // draft's window stayed put until the caret hit the bottom row and a fresh
    // frame finally landed. Deriving the window from the live caret here means
    // every caret move (arrows, click, home/end) follows immediately, not just
    // vertical moves. When the draft fits in the box there is no window.
    let firstShown = 0;
    if (totalVis > shownCount) {
      firstShown = Math.max(0, Math.min(caret.visRow - (shownCount - 1), totalVis - shownCount));
      if (caret.visRow < firstShown) firstShown = caret.visRow;
    }
    return { layout, caret, shownCount, firstShown, inputTop };
  }

  /**
   * Rows above the input dock claimed by floating layers, and the first row
   * above them. paint() and every hit-test MUST derive these here — every
   * past mismatch painted one thing and clicked another (wizard menu over
   * queued rows, clicks falling through floats onto transcript items).
   */
  function dockFloats(): { queueH: number; cmdH: number; top: number } {
    const { inputTop } = dockGeom();
    // painted frame's stack height when one is up (hit-tests match pixels)
    const queueH = tui.painted ? tui.painted.queueH : queueStackH();
    const cAvail = tui.cmdOut?.length ? Math.max(1, inputTop - queueH - 1) : 0;
    const cmdH = tui.cmdOut?.length ? Math.min(tui.cmdOut.length, cAvail) + (tui.cmdOut.length > cAvail ? 1 : 0) : 0;
    return { queueH, cmdH, top: inputTop - queueH - cmdH };
  }

  /**
   * First screen row belonging to the dock: the queued/steering rows stacked
   * above the input box plus the box itself. Same row budget paint() and
   * onClick() use, so scroll routing agrees with the pixels about where the
   * dock starts — the flex height and queue length fall out of dockGeom, no
   * special case needed for either.
   */
  function dockTopY(): number {
    const { inputTop } = dockGeom();
    return inputTop - (tui.painted ? tui.painted.queueH : queueStackH());
  }

  /** Height of the queued/steering stack, exactly as viewportH reserves it. */
  function queueStackH(): number {
    const pend = pendingLines();
    if (!pend.length) return 0;
    const { inputTop } = dockGeom();
    const shown = pend.slice(0, Math.max(1, inputTop - 1)).length;
    return shown + (pend.length > shown ? 1 : 0);
  }

  // ---- region architecture ----
  // The old paint() re-derived the ENTIRE grid whenever anything was dirty —
  // including 7x/sec for the spinner, so a one-glyph rotation cost a full
  // frame. The screen's row-hash diff made the OUTPUT cheap; the DERIVATION
  // was full-price. Regions fix the derivation: each region re-stamps only
  // when its own inputs changed (tracked by a cheap signature), and the
  // spinner tick re-derives the status bar alone.

  // setTuiScrollbar (config apply, called from outside startTui's closure)
  // uses this to force a full repaint on live switches
  clearKeyRef = () => {
    screen.forceRepaintAll();
    bumpAll();
  };

  /**
   * The plugin-facing door: `foxHost.repaint(region)` re-derives a region the
   * caller does not own.
   *
   * A plugin's own `paint` already re-runs on the signals it reads, so it needs
   * nothing for its own band. This is for the other case — a plugin that changed
   * something ANOTHER region renders (the transcript's viewport, the dock's
   * contents) has no signal to write, because that state is the host's. It asks
   * instead, and the host decides what re-deriving means.
   *
   * Same shape as `clearKeyRef`/`frameArmRef` above: assigned here, invoked from
   * anywhere, and `requestRepaint` refuses politely when no TUI is attached.
   * "transcript" routes through `itemsV` because that is what the transcript
   * region subscribes to; the rest map to their own counters.
   */
  setRepaintHandler((region) => {
    switch (region) {
      case "dock":
        bufV.bump();
        return;
      case "floats":
        cmdOutV.bump();
        return;
      case "overlay":
        overlayV.bump();
        return;
      case "status":
        statsV.bump();
        return;
      case "transcript":
        // itemsV alone re-derives the region but leaves layout's pass-1 memo
        // (versioned by countRev) serving the geometry it had — a caller that
        // repaints because content CHANGED then gets frames built on stale
        // counts, which is how a transcript can go blank with no error.
        // bumpItems does both: the signal the region reads AND the cache key.
        bumpItems();
        return;
      default:
        // no region named: the coarse path, same as a resize
        bumpAll();
    }
  });

  /**
   * The restart door, same shape as `setRepaintHandler` above.
   *
   * The bundled `restart` plugin contributes the COMMAND; this is the capability
   * behind it. A plugin cannot dispose paint regions, release the turn lock or
   * hand the terminal back, and re-deriving that order in plugin code would put
   * the one dangerous sequence in the tree where it must never be.
   */
  setRestartHandler(restartTui);


  /**
   * The layout split, as a comparable value.
   *
   * Dock, floats and overlay must re-stamp when the input box moves — but NOT
   * when the transcript merely grows. A streamed token changes `total` and
   * `scrollTop` on every delta; nothing anchored above the dock moves.
   *
   * This is what `LAYOUT_FIELDS` was doing by hand: a set of geometry field names
   * that had to be maintained beside a record that mixes ownership with
   * dependency. Here the split is a value with equality, so a frame that moves
   * nothing above the dock produces an identical string and the computed stops.
   * Nobody has to remember to update anything when a field is added.
   */
  const splitV = computed(() => {
    // SUBSCRIBE, then read: `painted` is a plain variable, so without this read
    // the computed would compute once and never recompute — every dependent
    // region would stay stamped at the very first frame's geometry.
    paintedV();
    const fr = tui.painted;
    if (!fr) return "";
    return `${fr.inputTop}:${fr.shownCount}:${fr.firstShown}:${fr.queueH}:${fr.vh}`;
  }, { label: "split" });

  // The left status line's "top"/"scrolled N%" label. Value equality matters:
  // a streamed token changes total/scrollTop constantly, but the rounded label
  // usually does not, so this computed keeps those tokens from repainting the
  // status region.
  const scrollPosV = computed(() => {
    paintedV();
    const fr = tui.painted;
    return fr ? scrollPositionLabel(fr.total, fr.scrollTop, fr.vh) : null;
  }, { label: "scrollPos" });

  /**
   * Regions, as reactive effects.
   *
   * One effect per region; each subscribes ONLY to the counters its paint reads.
   * This replaces markDirty()'s five-region fan-out and the whole
   * pushGeometry/onSplitMoved notification layer.
   *
   * `deps()` reads the counters BEFORE the readiness check on purpose: the
   * subscription set is established on the first run, so a paint skipped for
   * being too early still leaves its dependencies wired. A deps read placed
   * after an early return would subscribe nothing and the region would never
   * paint again.
   */
  
  const regionDisposers: Disposable[] = [];
  const region = (label: string, deps: () => void, paint: () => void) => {
    regionDisposers.push(
      effect(
        () => {
          deps();
          if (!tui.regionsLive) return;
          tui.inPaint = true;
          try {
            paint();
          } finally {
            tui.inPaint = false;
          }
        },
        { label },
      ),
    );
  };

  /** the transcript's own inputs — NOT the dock's, and vice versa */
  region(
    "transcript",
    () => {
      itemsV();
      streamV();
      scrollV();
      sizeV();
      scrollbarV();
      themeV();
      highlightV();
      promptV();
      cmdOutV();
      tui.inputRowsV();
    },
    () => void pushTranscriptFrame(),
  );

  region(
    "dock",
    () => {
      bufV();
      promptV();
      splitV();
      sizeV();
      themeV();
    },
    paintDock,
  );

  region(
    "floats",
    () => {
      promptV();
      cmdOutV();
      hintSelV();
      bufV();
      splitV();
      sizeV();
      themeV();
    },
    () => paintFloats(),
  );

  /**
   * The overlay reads only its own signal and the split. It must NOT depend on
   * `paintedV`: that bumps on every streamed token, and this region's content
   * (a modal list) is positioned by `inputTop`, which lives in `splitV`.
   */
  region(
    "overlay",
    () => {
      overlayV();
      splitV();
      sizeV();
      themeV();
    },
    () => paintOverlay(tui.painted?.inputTop ?? tui.H - 2),
  );

  region(
    "status",
    () => {
      statsV();
      busyV();
      remoteBusyV();
      flashV();
      scrollPosV();
      sizeV();
      themeV();
    },
    paintStatus,
  );

  /** The transcript's PUSH, wired into the compositor's guarded pushFrame:
   *  computeFrame off the frame path, stamp the plane when the Frame lands. */
  function pushTranscriptFrame(): Promise<void> {
    // Hit-tests answer from the SAME view that painted the frame — the row ->
    // key owner map and the item lookup cannot disagree about which row a click
    // landed on.
    let paintedSource: TranscriptSource<Item> | null = null;
    return screen.pushFrame(
      () => {
        const inp = frameInput();
        // FrameInput erases the item type; this app's source is always Items.
        paintedSource = (inp.source as TranscriptSource<Item> | undefined) ?? null;
        return computeFrame(inp);
      },
      (fr) => {
        // The impossible frame: content overflows the viewport but the built
        // window does not cover it. That can only mean the count geometry the
        // frame was assembled from disagrees with what the items render NOW —
        // a stale-cache poison of any origin — and painting it shows a blank
        // transcript with no error (the "black screen after a big change"
        // report). Drop every count cache and re-derive once; if the frame is
        // STILL impossible after a full invalidation, stamp it anyway rather
        // than loop — a wrong frame beats an infinite derive.
        if (fr.total > fr.vh && fr.rows.length - fr.winOffset < fr.vh && blankHeals < 2) {
          blankHeals++;
          countCache.clear();
          tui.countRev++;
          void pushTranscriptFrame();
          return;
        }
        blankHeals = 0;
        tui.scrollTop = fr.scrollTop;
        tui.stick = fr.stick;
        tui.painted = fr;
        tui.paintedSource = paintedSource;
        tui.inPaint = true;
        try { stampTranscript(fr); } finally { tui.inPaint = false; }
        // Tell the dependent regions the geometry of record moved. `splitV`
        // compares the layout fields by VALUE, so a frame that only grew the
        // transcript (every streamed token) produces an identical split and the
        // dock/floats/overlay effects do not run. That is the hand-maintained
        // `LAYOUT_FIELDS` set replaced by a value comparison — no field list to
        // update when one is added.
        paintedV.bump();
      },
      // A new Frame landed and the grid is already current (the stamp above
      // wrote it), so this only arms the flush. Re-pushing a region here is
      // exactly the idle spin fixed earlier in this file's history.
      () => {
        tui.dirty = true;
        schedulePaint();
      },
      // A derive/stamp throw is contained by pushFrame; surface it ONCE per
      // distinct message as an error item (the item itself re-derives the
      // transcript, so an undeduped report would loop the failure) and keep
      // the region alive for the next pass.
      (e) => {
        const msg = `transcript render failed: ${(e as Error)?.message ?? e}`;
        if (msg === lastTranscriptError) return;
        lastTranscriptError = msg;
        reportError(msg, e);
      },
    );
  }

  /** Last transcript-render error surfaced, so a deterministic failure reports once. */
  let lastTranscriptError = "";

  /** Consecutive blank-frame heals; reset by any frame that covers. */
  let blankHeals = 0;

  /** Stamp one computed Frame into the transcript plane. Pure cell writes. */
  function stampTranscript(fr: Frame): void {
    const st = (seg: Seg, fallback: number): number => {
      if (!seg.fg && !seg.bg && !seg.bold && !seg.italic && !seg.strike && !seg.href) return fallback;
      return screen.sgr(seg);
    };
    P.transcript.clearRows(0, tui.H);
    const winBase = fr.scrollTop - fr.winOffset;
    let y = 0;
    for (let i = fr.winOffset; i < fr.rowCount && y < fr.vh; i++, y++) {
      const row = fr.rows[i];
      const absolute = winBase + i;
      // Fill the row's background to the ACTUAL right edge: reserve the strip
      // column only when the scrollbar is drawn THIS frame (`fr.sbShowing`),
      // not whenever the feature is enabled. Using the global flag left a
      // one-column gap on short transcripts (no scrollbar) while the row's text
      // — wrapped at the full width — reached the edge, so a tool block's
      // background stopped one column short of its own first line.
      if (row.bg) P.transcript.fillRow(y, 0, fr.sbShowing ? tui.W - 1 : tui.W, row.bg);
      const mk = row.marker;
      const chipW = mk && "w" in mk ? mk.w : 0;
      if (mk && "label" in mk) {
        P.transcript.text(0, y, mk.label, screen.sgr({ fg: mk.fg, bg: mk.bg, bold: true }));
        P.transcript.text(chipW, y, " ", S.base);
      }
      const x0 = contentOriginForChip(chipW);
      let x = x0;
      for (const seg of row.segs) x = P.transcript.text(x, y, seg.t, st(seg, S.base));
      if (hasSel()) {
        const range = selRangeForRow(absolute, tui.selA!, tui.selB!, rowCells(row.segs));
        if (range) P.transcript.restyle(y, x0 + range.from, x0 + range.to + 1, C.selBg);
      }
    }
    if (SCROLLBAR && fr.sbShowing) {
      for (let sy = 0; sy < fr.vh; sy++)
        P.transcript.fillRow(sy, tui.W - 1, tui.W, sy >= fr.sb.ty && sy < fr.sb.ty + fr.sb.th ? S.sbThumb : S.sbTrack);
    }
  }


  function paintDock() {
    const fr = tui.painted;
    // NULL-FRAME FALLBACK: on the very first paint `painted` is still null (the
    // transcript's async computeFrame has not landed), but the dock must still
    // stamp the input box — derive the geometry directly, exactly as dockGeom's
    // no-frame branch does. Returning early here left the first frame's input
    // box empty (the "input box doesn't show text" report).
    const { layout, caret, shownCount, firstShown, inputTop } = dockGeom();
    void fr;
    let pendingCaret: { x: number; y: number } | null;

    // plane restamps fully: shrinking from 4 wrapped rows to 1 cannot leave
    // old text behind, because last frame's cells lived in the plane, not in
    // the grid — no prev-extent wipe, no scrollbar-column footnote
    P.dock.clearRows(0, tui.H);

    // input box background
    for (let i = 0; i < shownCount; i++) P.dock.fillRow(inputTop + i, 0, tui.W, S.inputBgRow);

    const d = display();
    void d;
    // any real char — even whitespace — is content; the placeholder only fills
    // a truly empty box, or it paints over leading indentation the user typed
    const empty = !tui.buf.length;
    const st0 = getPrompt()?.steps[getPrompt()!.idx];
    // with the custom box open the dock shows what is being typed, not the
    // filter — the two would otherwise fight over the same line
    const gp = getPrompt(); const selectFilter = gp && st0?.kind === "select" && !gp.entering ? gp.filter : "";
    // The prefix glyph is ONE constant: the wizard owns the same input box, so
    // it wears the same ❯. It used to swap to ›, which read as a different
    // control entirely — two arrows for one dock.
    const pfx = `${DOCK_PROMPT} `;
    // unescaped leading / (slash command) or ! (shell escape) gets its own
    // marker color; the rest of the line stays inputFg. Escaped (\/) stays
    // plain. Detection mirrors dispatch(): first non-whitespace char + !lit.
    const leadCh = tui.buf.find((c) => c.c.trim().length > 0);
    const dockMode =
      !getPrompt() && leadCh && !leadCh.lit && leadCh.c === "/" ? "cmd" : !getPrompt() && leadCh && !leadCh.lit && leadCh.c === "!" ? "shell" : "plain";
    // the arrow itself carries the mode color (cmd=info, shell=ok, else accent);
    // the / or ! stays plain — coloring the arrow reads cleaner than tinting a
    // bare punctuation char and matches how prompts signal "you are in X mode".
    const pfxArrow = DOCK_PROMPT;
    // The arrow carries the mode color, and a wizard is a mode of its own: the
    // color is what tells the reader "this dock wants an answer", not the glyph.
    const pfxStyle = getPrompt() ? S.wizard : dockMode === "cmd" ? S.cmd : dockMode === "shell" ? S.shell : S.prompt;
    const drawPrefix = (y: number, style = pfxStyle) => {
      P.dock.text(1, y, pfxArrow, style);
      // the gap takes the arrow's own style: it is blank, so only a style with a
      // background could show — and then it must match the arrow, not `prompt`
      P.dock.text(1 + charWidth(pfxArrow.codePointAt(0)!), y, " ", style);
    };
    if (selectFilter) {
      // a select step's keystrokes go to the filter — show them in the dock,
      // not just in the floating header, or typing feels dead
      // The prefix owns columns 1-2 (see drawPrefix), so the text starts at
      // column 3 like every other dock branch. It used to paint at column 1
      // and THEN draw the prefix over it, so the first characters sat under
      // the arrow and the caret (already computed at 3) was two columns right
      // of the visible text — 'the cursor is in the wrong place and I cannot
      // see what I typed'.
      drawPrefix(inputTop);
      P.dock.text(3, inputTop, selectFilter, S.inputFg);
      pendingCaret = { x: 3 + [...selectFilter].reduce((w, ch) => w + charWidth(ch.codePointAt(0)!), 0), y: inputTop };
    } else if (empty) {
      const placeholder = getPrompt()
        ? getPrompt()!.entering
          ? "(type an answer not in the list · enter submits · esc back to the list)"
          : st0!.kind === "select"
            ? "(type to filter · ↑↓ choose · enter confirms · esc cancels)"
            : `(${resolveField(st0!.hint, getPrompt()!.answers) ?? "type your answer"} · enter submits · esc cancels)`
        : "(type here — / commands · \\ escapes · ! shell · wheel/pgup scroll · click expands · drag/dbl-click selects)";
      drawPrefix(inputTop, getPrompt() ? S.wizard : S.dim);
      P.dock.text(3, inputTop, placeholder, S.dim);
      pendingCaret = { x: 3, y: inputTop };
    } else {
      const totalVis = layout.rows.length;
      for (let v = firstShown; v < Math.min(totalVis, firstShown + shownCount); v++) {
        const vr = layout.rows[v];
        const yy = inputTop + (v - firstShown);
        const isFirstVisual = vr.index === 0 && vr.startCol === 0;
        const prefix = isFirstVisual ? pfx : "  ";
        if (isFirstVisual) drawPrefix(yy);
        else P.dock.text(1, yy, prefix, S.prompt);
        // the leading / or ! stays plain; the arrow above carries the mode color
        P.dock.text(3, yy, vr.text, S.inputFg);
      }
      // input selection: same restyle-over-cells trick as the transcript
      const ir = tui.inputMod.inSelRange(tui.inSelAnchor, tui.cur);
      if (ir) {
        const it = tui.inputMod.inputText();
        for (let v = firstShown; v < Math.min(totalVis, firstShown + shownCount); v++) {
          const [rs, re] = tui.inputMod.rowBufRange(layout, v);
          const a = Math.max(rs, ir[0]);
          const b = Math.min(re, ir[1]);
          if (a >= b) continue;
          const wa = widthOf(it, a) - widthOf(it, rs);
          // wb is the END COLUMN (width up to b relative to row start), not
          // the selection's own width — `widthOf(b) - widthOf(a)` inverted
          // the range whenever a > rs, so rightward drags restyled ZERO cells
          // (no highlight at all) and leftward drags drew a short wrong strip
          // (back-fill of unselected cells). State was always correct — only
          // the highlight coordinates were.
          const wb = widthOf(it, b) - widthOf(it, rs);
          P.dock.restyle(inputTop + (v - firstShown), 3 + wa, 3 + wb, C.selBg);
        }
      }
      const cy = inputTop + Math.max(0, Math.min(shownCount - 1, caret.visRow - firstShown));
      pendingCaret = { x: 3 + caret.colW, y: cy };
    }
    tui.nextCaret = pendingCaret;
  }

  /** Row ranges floats actually painted last frame — ONLY these may be
   *  cleaned on re-derive (queue rows are transparent over the transcript;
   *  clearing the whole band would wipe transcript content under it). */
  function paintFloats() {
    const fr = tui.painted;
    if (!fr) return;
    const { inputTop } = fr;
    // the plane replaces the floatPainted bookkeeping: restamping from an
    // empty buffer is the complete picture — a float that vanished is just
    // absent, and the transcript underneath was never touched
    P.floats.clearRows(0, tui.H);

    // the question wizard floats where the command hints would (it supersedes
    // them — the dock is an answer field while a prompt is open)
    if (getPrompt()) {
      // one geometry for paint and clicks (see promptRows) — long labels wrap
      // rather than truncate, and a continuation line selects the same option
      const { rows, menuTop } = wizard.rows();
      const hTop = menuTop - rows.length;
      for (let i = 0; i < rows.length; i++) {
        P.floats.fillRow(hTop + i, 0, tui.W, S.barBgRow);
        P.floats.text(1, hTop + i, clipW(rows[i].text, tui.W - 2), rows[i].sel ? S.hintSel : S.hintDim);
      }
    }

    // queued + steering messages stack directly above the input box
    let queueRowsH = 0;
    const pend = pendingLines();
    if (pend.length) {
      queueRowsH = fr.queueH;
      const shown = pend.slice(0, queueRowsH);
      const qTop = inputTop - queueRowsH;
      const extra = pend.length > shown.length ? 1 : 0;
      for (let i = 0; i < shown.length; i++) {
        P.floats.text(1, qTop + i, clipW(shown[i], tui.W - 2), S.hintOnBase);
      }
      if (extra) {
        P.floats.text(1, qTop + shown.length, clipW(`… ${pend.length - shown.length} more — ctrl+up withdraws last`, tui.W - 2), S.hintOnBase);
      }
    }

    // floating command output
    let cmdRowsH = 0;
    if (tui.cmdOut?.length) {
      const avail = Math.max(1, inputTop - queueRowsH - 1);
      // Rendered through the SAME markdown path the transcript uses (renderMarkdown
      // → wrapCodeAware, copied from itemRows' md branch) so a command that PRINTS
      // a list looks like one: /todo emits `- [x] …` and gets the same task-list
      // glyphs and dimmed-done styling as a list in the transcript. Markdown is
      // NOT made global — a plain notice (/usage, /reload) has no markdown syntax,
      // so it round-trips to the same single plain segment as before.
      const panelBg = C.panelBg ?? C.toolBg;
      const mdRows = renderMarkdown(tui.cmdOut.join("\n")).flatMap((r) => wrapCodeAware(r, tui.W - 2));
      const shown = mdRows.slice(0, avail);
      cmdRowsH = shown.length + (mdRows.length > avail ? 1 : 0);
      const cTop = inputTop - queueRowsH - cmdRowsH;
      for (let i = 0; i < shown.length; i++) {
        // themed panel fill first: the box used to sit on the terminal's own
        // background (plain black), unrelated to the theme
        P.floats.fillRow(cTop + i, 0, tui.W, S.panelBgRow);
        // one style per segment, so task-list glyphs and dimmed done items keep
        // their colors against the panel background instead of flattening to it
        let x = 1;
        for (const seg of shown[i]) {
          const st = screen.sgr({
            fg: seg.fg ?? C.fg,
            bg: panelBg,
            ...(seg.bold ? { bold: true } : {}),
            ...(seg.italic ? { italic: true } : {}),
            ...(seg.strike ? { strike: true } : {}),
          });
          x = P.floats.text(x, cTop + i, seg.t, st);
        }
      }
      if (mdRows.length > avail) {
        P.floats.fillRow(cTop + shown.length, 0, tui.W, S.panelBgRow);
        P.floats.text(1, cTop + shown.length, clipW(`… ${mdRows.length - avail} more lines`, tui.W - 2), S.panelBgRow);
      }
    }

    const hints = hintText(Math.min(5, Math.max(1, inputTop - queueRowsH - cmdRowsH - 1)));
    if (hints.active && hints.rows.length) {
      const hTop = inputTop - queueRowsH - cmdRowsH - hints.rows.length;
      for (let i = 0; i < hints.rows.length; i++) {
        P.floats.fillRow(hTop + i, 0, tui.W, S.barBgRow);
        P.floats.text(1, hTop + i, hints.rows[i].text, hints.rows[i].sel ? S.hintSel : S.hintDim);
      }
    }

  }

  function paintStatus() {
    const barY = tui.H - 1;
    P.status.clearRows(0, tui.H);
    P.status.fillRow(barY, 0, tui.W, S.barBgRow);
    let lx = 1;
    if (Date.now() < tui.flashUntil && tui.flashMsg) {
      lx = P.status.text(lx, barY, `${tui.flashMsg}`, displayBusy() ? S.accent : S.ok);
    } else if (displayBusy()) {
      const frames = spinFrames();
      lx = P.status.text(lx, barY, clipW(`${frames[tui.frameIdx % frames.length]} ${tui.streamText !== null ? "responding" : "thinking"}${tui.busyMsg ? ` — ${tui.busyMsg}` : ""} ${elapsed()}`, tui.W - 2), S.spin);
    } else {
      const pos = scrollPosV();
      const suffix = pos ? ` · ${pos}` : "";
      const budget = Math.max(1, tui.W - 2 - Bun.stringWidth(suffix));
      lx = P.status.text(lx, barY, `${clipW("ready", budget)}${suffix}`, S.ok);
    }
    // right side: config `statusBar` names segments left-to-right (built-ins
    // cwd provider model ctx readOnly, plus plugin `statusSegments`); a null
    // or throwing plugin slot drops out of this repaint. A narrow window then
    // DROPS whole segments from the LEFT (cwd first) only as many as needed —
    // dropping everything because one segment overflows, or clipping
    // mid-text ("ctx 9…"), both read as corruption.
    const avail = tui.W - lx - 2;
    const ro = state.readOnly ? "read-only" : null;
    const stats = cachedStats(); // [cwd, provider, model, ctx+cache] least-first
    const segs: string[] = [];
    for (const name of statusBarSlots()) {
      if (name === "cwd") segs.push(stats[0]);
      else if (name === "provider") segs.push(stats[1]);
      else if (name === "model") segs.push(stats[2]);
      else if (name === "ctx") segs.push(stats[3]);
      else if (name === "cost") {
        // bundled:cost's tally — hidden when the plugin is disabled or there
        // is nothing to show yet (no model, no rate, or zero spend)
        if (!bundledDisabled("bundled:cost", state.config?.disabledPlugins ?? [])) {
          const c = costSegment(state.sessionId);
          if (c) segs.push(c);
        }
      } else if (name === "readOnly") {
        if (ro) segs.push(ro);
      } else {
        const seg = pluginSegment(name);
        if (seg !== null && seg !== undefined) segs.push(seg);
      }
    }
    let from = 0;
    let right: string;
    for (;;) {
      right = segs.slice(from).join(" · ");
      if (Bun.stringWidth(right) <= avail || from >= segs.length) break;
      from++;
    }
    if (right && from < segs.length) P.status.text(tui.W - 1 - Bun.stringWidth(right), barY, right, S.chromeOnBar);
  }

  /**
   * Draw the modal list in the space above the input dock.
   *
   * Every row is a filled background before any text, so nothing of the
   * transcript shows through — a half-transparent modal over a live streaming
   * response is unreadable. Rows are clipped by display *width*, not character
   * count, or a CJK title would push the columns past the right edge and the
   * no-autowrap grid would clip mid-cell.
   */
  function paintOverlay(inputTop: number) {
    // NULL GUARD: this runs asynchronously (makeRegionPush, and via the geometry
    // coordinator when a transcript frame moves inputTop/queueH). The overlay can
    // have been closed between the push being scheduled and it executing — the
    // old `overlay!` lied and `p.window(...)` threw "null is not an object
    // (evaluating 'j.window')" every time the input wrapped (wrap -> inputTop
    // moves -> geometry notify -> async re-push into a closed picker).
    //
    // PUSH CONSISTENCY (same contract as plugin planes): the push ALWAYS leaves
    // the plane in the correct state for "whatever is currently true". A null
    // overlay means the modal is gone, so the plane must be empty — clearRows
    // stamps "nothing" the same way a plugin's idle plane holds nothing. Without
    // this, a dismissed overlay left its last frame composited over the
    // transcript until something else happened to repaint those rows.
    const p = tui.overlay;
    P.overlay.clearRows(0, tui.H);
    if (!p) return;
    const bodyH = Math.max(1, inputTop - 3); // every row the hardware leaves free
    const top = Math.max(0, inputTop - bodyH - 2);
    const win = p.window(bodyH);
    const q = p.filter();
    P.overlay.clearRows(0, tui.H);
    P.overlay.fillRow(top, 0, tui.W, S.barBgRow);
    P.overlay.text(1, top, clipW(`sessions ${q ? `· filter: ${q}` : "· type to filter"}`, tui.W - 2), S.accent);
    for (let i = 0; i < bodyH; i++) {
      const y = top + 1 + i;
      const r = win.rows[i];
      const on = i === win.selRow;
      P.overlay.fillRow(y, 0, tui.W, on ? S.overlaySel : S.overlayRow);
      if (!r) {
        if (i === 0 && !win.rows.length) P.overlay.text(1, y, q ? `no match for "${q}"` : "(no sessions)", S.dim);
        continue;
      }
      const mark = r.current ? "*" : on ? "›" : " ";
      P.overlay.text(1, y, clipW(`${mark} ${r.cells.join("  ")}`, tui.W - 2), on ? S.overlaySel : S.overlayRow);
    }
    const y = top + 1 + bodyH;
    P.overlay.fillRow(y, 0, tui.W, S.barBgRow);
    P.overlay.text(1, y, clipW(p.footer(), tui.W - 2), p.pendingConfirm() ? S.err : S.hintDim);
  }

  function clipW(s: string, cols: number): string {
    if (Bun.stringWidth(s) <= cols) return s;
    let out = "";
    let w = 0;
    for (const ch of s) {
      const cw = charWidth(ch.codePointAt(0)!);
      if (w + cw > cols) break;
      out += ch;
      w += cw;
    }
    return out;
  }

  /** Display width of the first `upto` buffer indices of `s` (inverse of inputMod.indexAtWidth). */
  function widthOf(s: string, upto: number): number {
    let w = 0;
    let i = 0;
    for (const ch of s) {
      if (i >= upto) break;
      w += charWidth(ch.codePointAt(0)!);
      i++;
    }
    return w;
  }

  // ---- loop ----
  
   // themeName() the current styles were built from
  function doResize(w: number, h: number) {
    if (w < 5 || h < 3) return;
    if (w === tui.W && h === tui.H) return;
    // Everything below `widthChanged` is keyed by WIDTH. A height-only drag
    // (the common case: pulling the window's bottom edge) moves no row break,
    // so dropping those caches made a vertical drag re-wrap the entire history
    // for nothing — 1470 renders and ~190 ms per step on a 2820-message session.
    const widthChanged = Math.max(20, w) !== tui.W;
    tui.W = Math.max(20, w);
    tui.H = Math.max(8, h);
    screen.resize(tui.W, tui.H); // zeroes the grid; forceRepaintAll makes flush re-emit every row
    if (widthChanged) {
      initStyles();
      tui.paintedTheme = themeName();
      lineCache.clear();
      tui.inputMod.invalidate(); // the input wrap is width-keyed — a stale wrap kept
      // the dock at the old width's row breaks until the next edit
      streamKernels.clear(); // stream rows are width-keyed too
    }
    screen.forceRepaintAll();
    bumpAll(); // re-push every region at the new geometry
  }

  /** A /theme switch must rebuild every cached style id, not just the next row. */
  function rethemeIfNeeded() {
    if (themeName() === tui.paintedTheme) return;
    initStyles();
    tui.paintedTheme = themeName();
    lineCache.clear();
    streamKernels.clear(); // cached stream rows carry old-theme seg colors
    thinkKernels.clear(); // so do think kernels: C.think is baked into their segs at creation
    screen.forceRepaintAll();
    bumpAll();
  }

  
  function tickSpinner() {
    rethemeIfNeeded();
    if (!displayBusy()) return; // a viewer's spinner mirrors the owner's turn
    const now = Date.now();
    if (now - tui.lastSpinAt < 140) return;
    tui.lastSpinAt = now;
    // Resolve the frame set here too: it is theme-driven (spinFrames), so the
    // tick must ask the theme for the count, not reuse a paint-scope local.
    // Reading a name only paintStatus() declared threw ReferenceError the first
    // time a turn went busy — the crash that emptied the screen.
    tui.frameIdx = (tui.frameIdx + 1) % spinFrames().length;
    // spinner tick: the status region re-derives from current state. It is an
    // effect subscribed to statsV, so bumping that is the whole push — the
    // frame it lands in owns the composite and the flush.
    bumpStats();
  }

  async function run() {
    try {
      term.begin();
      term.onResize(doResize);
      doResize(term.size().width, term.size().height);
      // OSC 7 cwd + initial title: the session directory never drifts (exec's
      // contract), so both are set-once here; the title is refreshed at turn
      // start/end boundaries instead.
      term.setCwd(state.cwd);
      term.setTitle(`fox — ${state.sessionId || "new"}`);

      // Stray-output quarantine. Plugins, MCP children and library code that
      // write to stdout/stderr directly would shred the grid mid-frame. While
      // the TUI owns the terminal those writes are RECORDED and never shown:
      // the accumulated text is presented at exit as an error panel (so a
      // broken plugin's output is still reachable, but it never corrupts the
      // running UI). The TUI's own painting goes through
      // Bun.stdout.writer() (term.ts), which none of this touches.
      // Bounded tail, not an unbounded array: a chatty plugin or MCP child can
      // print for the whole session, and the old `stray.push(s)` grew without
      // limit — then threw the last 40 lines of tens of thousands at exit.
      // Keep the same policy keepTail() applies to tool output: retain the
      // RECENT end (which is what the user is waiting on) and report what was
      // dropped. Trim to a line boundary so the exit panel never opens mid-line.
      const STRAY_CAP = 64_000; // chars retained for the exit panel
      let stray = "";
      let strayDropped = 0;
      const origOut = process.stdout.write.bind(process.stdout);
      const origErr = process.stderr.write.bind(process.stderr);
      const origConsole = { log: console.log, info: console.info, warn: console.warn, error: console.error };
      const asText = (c: unknown): string => (c instanceof Uint8Array ? new TextDecoder().decode(c) : String(c));
      const capStray = (chunk: unknown) => {
        const s = asText(chunk);
        stray += s;
        if (stray.length > STRAY_CAP) {
          const cut = stray.length - STRAY_CAP;
          strayDropped += cut;
          stray = stray.slice(cut);
          const nl = stray.indexOf("\n"); // drop the half line the cut landed in
          if (nl >= 0) {
            strayDropped += nl + 1;
            stray = stray.slice(nl + 1);
          }
        }
      };
      const swallow = (chunk: unknown, ...rest: unknown[]) => {
        capStray(chunk);
        // The write DID reach the terminal — we cannot un-write it. Worse, it
        // corrupted cells that `Screen`'s own buffers still believe are
        // correct: `flush()` compares each row's hash against `prevHash`, finds
        // them equal, writes nothing, and the scribble stays on screen
        // forever. That is the black input dock that only a manual refresh
        // healed.
        //
        // forceRepaintAll() is the fix: it invalidates every row's hash, so the
        // NEXT flush re-emits the whole grid from the (intact) planes and
        // paints over the scribble. Cheap — one fill of H floats.
        //
        // bumpAll schedules that flush, but NOT from inside a paint: a
        // plugin region that writes every frame would otherwise re-arm the
        // frame loop from within itself and spin forever.
        screen.forceRepaintAll();
        if (!tui.inPaint) bumpAll();
        (rest.find((x) => typeof x === "function") as (() => void) | undefined)?.();
        return true;
      };
      (process.stdout as { write: unknown }).write = swallow;
      (process.stderr as { write: unknown }).write = swallow;
      // Bun also exposes fd 1/2 as `Bun.stdout` / `Bun.stderr`, and they are
      // SEPARATE objects: a dependency calling `Bun.stderr.write(...)` reaches
      // the terminal without touching the patched `process.*` properties, so it
      // used to paint straight over the grid. Shadow the method on the objects
      // themselves (an own property beats the prototype's) so that path is
      // quarantined by the same buffer. `Bun.stdout.writer()` is still a way
      // past this — the TUI's own painting uses it — which is why the provider
      // layer also refuses to hand the SDK a dumping onError.
      const origBunOut = Bun.stdout.write.bind(Bun.stdout);
      const origBunErr = Bun.stderr.write.bind(Bun.stderr);
      (Bun.stdout as unknown as { write: unknown }).write = swallow;
      (Bun.stderr as unknown as { write: unknown }).write = swallow;
      console.log = console.info = (...a: unknown[]) => capStray(a.map(String).join(" "));
      console.warn = console.error = (...a: unknown[]) => capStray(a.map(String).join(" "));

      /**
       * The layer under the JS patches: the descriptors themselves.
       *
       * Everything above intercepts function CALLS. A child spawned with
       * `stderr: "inherit"`, a native library, or anything holding its own
       * reference to fd 1/2 writes to the descriptor directly and never touches
       * a patched property — which is exactly how output kept reaching the grid
       * even with every JS channel covered, and why it could appear minutes
       * later (a background child finally logging).
       *
       * `term` took ownership at startup (src/tui/own.ts): fd 1 and fd 2 are a
       * capture file, and the only handle on the terminal is private to it. So
       * this is no longer a defence to race against — it is the TUI reading
       * back what attempted to reach its screen.
       *
       * Draining runs on a timer rather than per frame: the capture is a file,
       * reading it costs a stat + read, and a child's diagnostics are not
       * urgent. Null capture path ⇒ ownership could not be taken (no libc), and
       * the JS patches above remain the only defence.
       */
      const capturesToFile = term.capturePath() !== null;
      let captureTimer: ReturnType<typeof setInterval> | null = null;
      if (capturesToFile) {
        const drainCaptured = () => {
          const text = term.drainCaptured();
          if (text) capStray(text);
        };
        captureTimer = setInterval(drainCaptured, 1000);
        captureTimer.unref?.();
      }

      /**
       * A synchronous throw nobody caught. Bun's default handler prints the
       * stack to fd 2 and exits — over the grid, with the alt screen still up
       * and the terminal left in raw mode. That is the "black screen" variant
       * of the same bug as the SDK dump: the user loses the UI, the session
       * hint, and any explanation of what happened.
       *
       * Instead: put ONE line in the transcript, leave the stack for the exit
       * panel, and leave through the normal exit path so the terminal is
       * restored.
       */
      function onUncaught(e: unknown) {
        try {
          origErr(`${(e as Error)?.stack ?? String(e)}\n`);
        } catch {}
        try {
          const msg = (e as Error)?.message ?? String(e);
          const stack = (e as Error)?.stack ?? "";
          // include the first stack frame so the transcript shows WHERE, not
          // just WHAT — a bare "internal error" with a minified-bundle stack
          // is unactionable
          const where = stack.split("\n")[1]?.trim() ?? "";
          reportError(`internal error: ${msg}${where ? ` — ${where}` : ""}`, e);
        } catch {}
        try {
          gracefulExit(1);
        } catch {
          process.exitCode = 1;
        }
      }
      const restoreOutput = () => {
        (process.stdout as { write: unknown }).write = origOut;
        (process.stderr as { write: unknown }).write = origErr;
        (Bun.stdout as unknown as { write: unknown }).write = origBunOut;
        (Bun.stderr as unknown as { write: unknown }).write = origBunErr;
        Object.assign(console, origConsole);
        process.off("uncaughtException", onUncaught);
        // The descriptor capture lives in `term`, which restored fd 1/2 in
        // term.end() — that already ran, because the panel below must print on
        // the REAL terminal. Anything captured but not yet drained arrives here.
        if (captureTimer) {
          clearInterval(captureTimer);
          captureTimer = null;
        }
        {
          const tail = term.drainCaptured();
          if (tail) capStray(tail);
        }
        // The exit panel: everything the UI swallowed while it was up, in one
        // block. It is the "error panel" — a plugin that printed a stack trace,
        // an MCP child that complained, a library that warned: all of it is here
        // instead of being lost (or smeared over the grid).
        if (stray.length) {
          // Strip control characters: this text is about to be written to the
          // real terminal AFTER the alt screen is gone, so an ESC in it would
          // still move the cursor and recolor the user's shell prompt. Tab and
          // newline stay; everything else non-printing goes.
          const lines = stray
            .split("\n")
            .map((l) => l.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, ""))
            .filter((l) => l.trim().length > 0);
          const shown = lines.slice(-40);
          const rule = "─".repeat(Math.min(78, term.size?.().width ?? 78));
          const more = [
            lines.length > shown.length ? `… ${lines.length - shown.length} more line(s)` : "",
            strayDropped ? `… ${strayDropped} char(s) dropped past the ${STRAY_CAP}-char panel cap` : "",
          ].filter(Boolean);
          origErr(
            `\n${rule}\n` +
              ` fox-agent: ${lines.length} line(s) of output were captured while the TUI was running\n` +
              `${rule}\n` +
              `${shown.join("\n")}\n` +
              (more.length ? `${more.join("\n")}\n` : "") +
              `${rule}\n`,
          );
        }
      };
      tui.restoreOutputRef = restoreOutput;

      // Synchronous throws: Bun's default prints the stack over the grid and
      // exits with the terminal in raw mode. Route it through the exit path.
      process.on("uncaughtException", onUncaught);

      // Last-resort net: a floating promise that rejects must never leave the
      // spinner running forever with no way to submit. console.error would
      // corrupt the grid, so surface it as a transcript item instead.
      process.on("unhandledRejection", (reason) => {
        const msg = (reason as Error)?.message ?? String(reason);
        const stack = (reason as Error)?.stack ?? "";
        const where = stack.split("\n")[1]?.trim() ?? "";
        reportError(`internal error: ${msg}${where ? ` — ${where}` : ""}`, reason);
        // only stand the spinner down when no turn is actually running — the
        // rejection may have come from an unrelated floating promise, and
        // resetting a live turn's busy flag here would let a queued message
        // dispatch into it
        if (!tui.busy) {
          setBusy(false);
          drainQueue();
        } else {
          // a turn is live: the exiting `reportError` above is the surface, and
          // standing the spinner down here would let a queued message dispatch
          // into the running turn
          try {
            origErr(`${(reason as Error)?.stack ?? String(reason)}\n`);
          } catch {}
        }
      });

      if (state.sessionId) getSession(state.sessionId);
      // the TUI can open a picker, and holds the one session whose handle must
      // survive the picker reading every other session's usage
      state.interactive = true;
      if (state.sessionId) {
        pinSession(state.sessionId);
        attachTuiHost(state.sessionId);
      }

      const dec = createDecoder(onKey);
      term.onKey((data) => dec.feed(data));

      // First frame BEFORE anything expensive: transcript replay and
      // config/plugin loading happen once the window is already up.
      //
      // Regions become live here and every effect runs synchronously, so the
      // first grid is complete before the first flush. Before this point the
      // effects exist but skip painting (see `regionsLive`): their dependency
      // wiring is already established, they just have nothing to draw into yet.
      tui.regionsLive = true;
      bumpAll();
      refresh();
      flushNow(); // every region stamps its plane now, synchronously
      screen.composite();
      screen.flush();
      term.flush();
      // show the input caret from the very first frame, not only after the
      // first keypress — the frame loop's moved-check starts from null and
      // would otherwise leave the cursor hidden until something dirties it
      const caret0 = tui.nextCaret ?? { x: 3, y: tui.H - 2 };
      term.setCursor(caret0.x, caret0.y);
      term.flush();
      tui.dirty = false;
      applyRuntimeConfig();
      // The startup block comes AFTER refresh() (see welcomeBlock's comment),
      // and only for a genuinely fresh launch — a resumed session has its
      // Chrome (welcome/session-info) is a VIRTUAL header from chromeItem(),
      // rendered whenever pendingSession/sessionId says so — no explicit
      // welcomeBlock() push needed. Bare `fox -c`: pickSessionOnBoot hides the
      // banner via chromeVisible() (the picker is the whole screen).
      // Second opener of the same session becomes the read-only viewer.
      if (state.sessionId && !state.pendingSession) refreshLock(state.sessionId);
      // Bare `fox -c`: the session choice is an in-TUI overlay, not a pre-TUI
      // chooser — boot unbound and offer the picker immediately.
      if (state.pickSessionOnBoot) openPicker({ kind: "sessions" });

      // ---- live status mirror + turn-lock poll ----
      /**
       * Two jobs on one 500ms timer, because the lock is TURN-scoped and so
       * read-only-ness now comes and goes while the TUI stays open.
       *
       * 1. `refreshLock` re-reads the marker, so the moment another process's
       *    turn ends this TUI becomes a writer again (and vice versa).
       * 2. While it IS read-only, mirror what the owning process publishes —
       *    its spinner, busy label and streaming text go into the same local
       *    variables paint() already renders, and new transcript rows trigger
       *    the same refresh() an owning TUI runs. Without this a viewer would
       *    read "ready" while the owner was mid-turn.
       *
       * Ordered mirror-then-flip on purpose: the tick that sees the owner's
       * turn end still refreshes, so the row it wrote last is not stranded.
       */
      /** the display projection's watermark at the last mirrored refresh */
      let lastStamp: string | null = null;
      let lastLiveAt = 0;
      const pinnedMirrorId = state.sessionId;
      if (state.sessionId) {
        const mirror = () => {
          try {
            if (state.sessionId !== pinnedMirrorId) {
              // switched (or left) sessions: this poll is about the one it
              // was seeded from — switchSession re-runs refreshLock for the new
              // one, and a stale id would mirror the wrong transcript
              if (tui.mirrorTimer) clearInterval(tui.mirrorTimer);
              tui.mirrorTimer = null;
              if (tui.mirrorDebounce) clearTimeout(tui.mirrorDebounce);
              tui.mirrorDebounce = null;
              tui.mirrorWatcher?.close();
              tui.mirrorWatcher = null;
              return;
            }
            // never mirror over a turn this process is running itself
            if (state.readOnly && !tui.busy) {
              const live = kvGet<LiveStatus>(state.sessionId!, "live");
              if (live && live.at !== lastLiveAt) {
                lastLiveAt = live.at;
                tui.remoteBusy = live.busy;
                tui.busyMsg = live.busyMsg;
                const st = live.streaming;
                if (st !== tui.streamText) {
                  tui.streamText = st;
                  streamKernels.clear(); // a new stream: all width kernels rebuild
                }
                tui.startedAt = live.startedAt;
                // a mirrored owner turn changes exactly what the status bar and
                // the streaming tail show — not the item list, which refresh()
                // below owns when new rows actually land
                bumpBusy();
                bumpStream();
                bumpStats();
              }
              // new transcript rows (tool results, settled messages) — refresh()
              // rebuilds the virtual transcript from the display projection's
              // metadata and re-seals nothing (a viewer never owns liveThink).
              // The watermark is `<last msg seq>:<last op seq>`, so a ctx op that
              // hides a row also refreshes a viewer.
              //
              // Project FIRST, every tick. A resident projection's cached stamp
              // does not move when rows land, so reading displayStamp() before
              // projectDisplay() left the viewer frozen on the history it opened
              // with. projectDisplay() is incremental and metadata-only: the
              // intended cheap poll.
              const stamp = pollDisplayStamp(state.sessionId!);
              if (lastStamp !== null && stamp !== lastStamp) refresh();
              lastStamp = stamp;
            }
            // last: the flag may flip to false because the owner's turn ended
            refreshLock(state.sessionId!, false);
            if (state.config?.ownerDaemon) void peekRefresh(state.sessionId!).catch(() => {});
          } catch {}
        };
        mirror(); // seed lastStamp before the first frame, so history is not "new"
        // Event-driven, not polled: the owning process writes this session's
        // SQLite (WAL) on every appended row / published live status, so a
        // filesystem watch on the sessions dir fires exactly when there is
        // something to mirror. Debounced (a turn writes in bursts) and gated by
        // the same watermark check inside mirror(), so a spurious event costs
        // one cheap incremental projection, not a repaint. A slow fallback poll
        // covers the platforms/cases where fs.watch misses (WAL checkpoint
        // renames, network filesystems) — responsiveness comes from the watch,
        // correctness from the fallback.
        const dbBase = `${pinnedMirrorId}.db`;
        const onChange = (filename: string | null) => {
          if (state.sessionId !== pinnedMirrorId) return;
          if (filename && !filename.startsWith(dbBase)) return;
          if (tui.mirrorDebounce) return; // a mirror is already pending this burst
          tui.mirrorDebounce = setTimeout(() => {
            tui.mirrorDebounce = null;
            mirror();
          }, 80);
          tui.mirrorDebounce.unref?.();
        };
        try {
          tui.mirrorWatcher = watch(sessionsDir(), { persistent: false }, (_e, filename) =>
            onChange(typeof filename === "string" ? filename : null),
          );
        } catch {
          tui.mirrorWatcher = null; // watch unavailable: the fallback poll carries it
        }
        // Fallback poll only: 2.5s (was 500ms). The watch drives the live case.
        tui.mirrorTimer = setInterval(mirror, 2500);
        tui.mirrorTimer.unref?.();
      }

      let lastCaretKey: string | null = null;
      // Frame interval honors tuiFrameMs (config, default 16). FULLY PUSH-based:
      // region pushes (markDirty / direct push* / tickSpinner) stamp their planes
      // and do NOT composite. THIS tick owns the single composite for the whole
      // grid, then flushes changed rows and repositions the caret.
      //
      // It used to be five composites per event — one per region push. They all
      // did full work because composite() does not consume dirtyRows (a test
      // pins that, so flush can still diff them). Measured at 400x120: 3.65 ms
      // for one, 18.13 ms for five, against a 16.7 ms frame budget.
      const frameTick = async () => {
        tickSpinner();
        if (!tui.dirty) return;
        tui.dirty = false;
        if (PROF) profMark = performance.now();
        try {
          // Materialize any plugin region added/removed by a reload BEFORE the
          // flush, so a new region's effect exists in time to paint this frame.
          //
          // This is also the fix for a regression: the old call site lived in
          // markDirty(), and deleting markDirty() left resolvePluginRegions()
          // with no caller at all — every plugin region silently stopped being
          // created. Nothing caught it because no test exercises a region. The
          // call now sits on the frame path, which cannot be removed without
          // taking the whole loop with it.
          resolvePluginRegions();
          // Drain every effect the signals invalidated, BEFORE compositing. This
          // is the whole push model in one line: signals marked regions stale,
          // the effects restamp their planes here, and the single composite below
          // folds them. A region whose dependencies did not move never runs —
          // which is what stops a keystroke from re-deriving the transcript.
          flushNow();
          tui.lastTickAt = performance.now();
          const q0 = PROF ? performance.now() : 0;
          const caret = tui.nextCaret ?? { x: 3, y: tui.H - 2 };
          const caretKey = `${caret.x},${caret.y}`;
          const moved = caretKey !== lastCaretKey;
          if (moved) term.hideCursor(); // visible cursor mid-repaint ghosts on Windows Terminal
          screen.composite(); // the ONE composite per frame — see the note above
          const q2 = PROF ? performance.now() : 0;
          screen.flush();
          if (PROF) profLine(`full paint=${(q2 - q0).toFixed(1)} flush=${(performance.now() - q2).toFixed(1)} items=${tui.items.length} ${tui.W}x${tui.H}`);
          if (process.env.FOX_AGENT_TRACE && screen.lastDirty()) {
            try {
              appendFileSync(process.env.FOX_AGENT_TRACE + ".grid", `⟦frame⟧\n${screen.dumpGrid()}\n`);
            } catch {}
          }
          term.flush();
          term.setCursor(caret.x, caret.y);
          term.flush();
          if (moved) lastCaretKey = caretKey;
          if (PROF && performance.now() - profMark > 20) profLine(`SLOWFRAME total=${(performance.now() - profMark).toFixed(1)}ms`);
        } catch (e) {
          // painting over the grid with a stack trace is how raw errors leak.
          // This used to gracefulExit(1): one bad row (a resume replaying an
          // item the current renderer chokes on) took the whole session down —
          // the "black screen on resume" and "randomly exits" reports were the
          // same bug. Recover instead: drop every render cache (the bad row is
          // almost certainly cached), log, tell the user once, and keep the
          // session alive — the next tick re-renders from scratch.
          const errStack = (e as Error)?.stack ?? String(e);
          try {
            origErr(`fox-agent: render error (recovered): ${errStack}\n`);
            // also append to the debug log so a dev run (bun src/cli.ts) shows
            // the FULL unminified stack — the transcript shows one frame only,
            // and the compiled bundle's stack is minified to single letters
            appendFileSync(join(process.env.FOX_AGENT_HOME ?? tmpdir(), "debug.log"), `[render error] ${errStack}\n`);
          } catch {}
          lineCache.clear();
          streamKernels.clear();
          thinkKernels.clear();
          frameErrors++;
          if (frameErrors <= 1 && !tui.exitCode) {
            try {
              // include the first stack frame so the transcript shows WHERE,
              // not just THAT — a bare "render error" with a minified-bundle
              // stack is unactionable
              const where = errStack.split("\n")[1]?.trim() ?? "";
              const what = (e as Error)?.message ?? String(e);
              push("error", `render error: ${what}${where ? ` — ${where}` : ""}`);
            } catch {}
          }
          tui.dirty = true; // next tick repaints everything from clean caches
        }
      };
      let frameErrors = 0; // a second consecutive render error stays panel-only
      let frameTimer: ReturnType<typeof setInterval> | null = null;
      const armFrameTimer = (ms: number) => {
        if (frameTimer) clearInterval(frameTimer);
        frameTimer = setInterval(frameTick, Math.max(8, Math.min(250, Math.floor(ms))));
      };
      tui.tickRef = frameTick;
      frameArmRef = armFrameTimer;
      armFrameTimer(state.config?.tuiFrameMs ?? 16);

      try {
        await new Promise<void>((resolve) => {
          tui.finish = resolve;
          if (tui.exiting) resolve(); // exited during startup
        });
      } finally {
        if (frameTimer) clearInterval(frameTimer);
        frameArmRef = null;
      }
      if (tui.exitCode) process.exitCode = tui.exitCode;
      return restartTo;
    } catch (e) {
      try {
        tui.restoreOutputRef?.();
      } catch {}
      console.error("[fox-agent] fatal:", (e as Error)?.message ?? e);
      try {
        term.end();
      } catch {}
      process.exitCode = 1;
      return null;
    }
  }

  return await run();
}
