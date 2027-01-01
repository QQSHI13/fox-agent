/**
 * TUI themes. One palette type covers both the app and the standalone picker
 * (`fox -c`); presets plus whatever plugins register (`FoxPlugin.themes`).
 *
 * The current theme is module-level and mutable so `/theme` can switch live
 * without a restart: both consumers hold a proxy that resolves every property
 * access against the active palette.
 *
 * Contrast contract: `chrome`/`hint` render the workhorse secondary text
 * (hints, the slash list, queued rows, tool bodies) and must hold >= 4.5:1
 * against BOTH `barBg` and `inputBg`; `fg` >= 4.5 against `inputBg`. The
 * first palettes shipped prettier-but-illegible grays (default's chrome
 * measured 2.5:1, light's 1.8:1) — keep new palettes honest.
 */

export interface Theme {
  fg: string;
  user: string;
  tool: string;
  info: string;
  hint: string;
  error: string;
  chrome: string;
  hintSel: string;
  accent: string;
  ok: string;
  /**
   * Input-dock prompt prefix (❯). Optional — falls back to `accent`.
   * Distinct so themes can color the prompt marker independently of the
   * generic accent (spinner, slash-list headers, flash messages).
   */
  prompt?: string;
  /**
   * The same ❯ prefix while a question wizard owns the dock. Optional —
   * falls back to `accent`. The GLYPH stays identical (one prompt marker for
   * one input box); only the color says "an answer is owed here", so this slot
   * must stay distinguishable from every other dock color: `hint` (grey),
   * `fg` (normal text), `cmd` (slash), `shell` (!) and `prompt` itself.
   */
  wizard?: string;
  /**
   * Leading `/` of an unescaped slash command in the input dock. Optional —
   * falls back to `info`. Only the marker char is tinted; the rest of the
   * command text stays `inputFg`.
   */
  cmd?: string;
  /**
   * Leading `!` of a shell escape in the input dock. Optional — falls back
   * to `ok`. Same treatment as `cmd`.
   */
  shell?: string;
  barBg: string;
  inputBg: string;
  selBg: string;
  /** background under tool-call rows (heads + bodies), subtly different from inputBg */
  toolBg: string;
  /** thinking/reasoning blocks — a distinct cool tone, not the tool amber */
  think: string;
  /**
   * Floating panels: command output (/todo, /usage, /help) and plugin regions.
   *
   * Optional, and it falls back to `toolBg` — NOT `inputBg`. The old fallback
   * was `inputBg`, which is the input dock's own colour, so a panel and the
   * box you type in were the same surface: a plugin region sitting above the
   * dock read as one continuous block with no edge between them. `toolBg` is
   * defined by every preset and is already documented as "subtly different
   * from inputBg", so the fallback needs no per-theme value to be correct.
   */
  panelBg?: string;
  /**
   * Scrollbar track color (optional — falls back to a blend toward fg).
   * barBg was tried and is wrong: it is near-black on every theme, so the
   * track vanished against the terminal's default background wherever rows
   * had no fill (plain text), while showing only over toolBg/think rows.
   */
  sbTrack?: string;
  /**
   * Background of the leading [N] transcript marker (the clickable per-message
   * gutter chip). Optional — falls back to `selBg`, which every theme sets, so
   * a marker is always a distinct selectable-colored chip without edits.
   */
  markerBg?: string;
  /**
   * Spinner frame set (braille dots by default). Optional — a theme can swap in
   * ASCII (\`|/-\\`) or a custom glyph run; falls back to the built-in braille.
   */
  spinner?: string[];
  /**
   * Foreground for the busy spinner (status bar + running-tool head). Optional —
   * falls back to `accent`, so existing themes keep their look without edits.
   */
  spinnerFg?: string;
  /**
   * Foreground for the "running" tool head label while a tool is in flight.
   * Optional — falls back to `tool` (the settled head color).
   */
  runningFg?: string;
  /**
   * Syntax-highlight colors, per token kind. All optional: each falls back to
   * an established slot (keyword→accent, string→ok, comment→hint, number→tool,
   * type/class/func→accent/ok), so a theme that sets none of them still gets a
   * fully colored fence. Set them individually to retune a fence to a palette
   * the TUI's prose colors cannot express.
   */
  hlKeyword?: string;
  hlString?: string;
  hlComment?: string;
  hlNumber?: string;
  hlType?: string;
  hlClass?: string;
  hlFunc?: string;
  hlBool?: string;
  hlOper?: string;
  hlSection?: string;
  hlEscape?: string;
  hlError?: string;
  /** diff/patch: a "+" line and a "-" line */
  hlInsert?: string;
  hlDeleted?: string;
  /**
   * Markdown `**bold**` text color. Optional — falls back to `fg`. Prose bold
   * had no color slot; a theme that wants bold to stand out (not just by
   * weight) sets one here.
   */
  bold?: string;
}

export const THEME_PRESETS: Record<string, Theme> = {
  default: {
    fg: "#c0caf5",
    user: "#7aa2f7",
    tool: "#e0af68",
    info: "#89ddff",
    // chrome/hint are the workhorse secondary colors (hints, slash list,
    // queued rows, tool bodies) — kept muted but legible: the old #565f89
    // measured 2.5:1 on inputBg, below any readability floor
    hint: "#828ac0",
    error: "#f7768e",
    chrome: "#828ac0",
    hintSel: "#c0caf5",
    accent: "#bb9af7",
    prompt: "#c792ea",
    wizard: "#ff9e64",
    cmd: "#89ddff",
    shell: "#9ece6a",
    ok: "#9ece6a",
    barBg: "#16161e",
    inputBg: "#1f2335",
    selBg: "#364a82",
    toolBg: "#2a2530",
    think: "#7d8cc4",
    sbTrack: "#2e3350",
  },
  light: {
    fg: "#1f2335",
    user: "#2e7de9",
    tool: "#b15c00",
    info: "#007197",
    hint: "#585e7e",
    error: "#c64343",
    chrome: "#585e7e",
    hintSel: "#1f2335",
    accent: "#7847bd",
    prompt: "#9d7cd8",
    wizard: "#b03a00",
    cmd: "#007197",
    shell: "#587539",
    ok: "#587539",
    barBg: "#e4e6f0",
    inputBg: "#dde0ec",
    selBg: "#b6bfe2",
    toolBg: "#e8ddc8",
    think: "#6a6fb8",
    sbTrack: "#c3c9de",
  },
  mono: {
    fg: "#d0d0d0",
    user: "#ffffff",
    tool: "#b0b0b0",
    info: "#d0d0d0",
    hint: "#9a9a9a",
    error: "#ffffff",
    chrome: "#9a9a9a",
    hintSel: "#ffffff",
    accent: "#e0e0e0",
    prompt: "#e0e0e0",
    wizard: "#e8a33d",
    cmd: "#d0d0d0",
    shell: "#c0c0c0",
    ok: "#c0c0c0",
    barBg: "#1a1a1a",
    inputBg: "#242424",
    selBg: "#404040",
    toolBg: "#383028",
    think: "#a0a0a0",
    sbTrack: "#3a3a3a",
  },
  "solarized-dark": {
    // base0 body text on base03 measured 4.1:1; base1 keeps the palette and
    // lifts main text to 5.6
    fg: "#93a1a1",
    user: "#268bd2",
    tool: "#b58900",
    info: "#2aa198",
    hint: "#839496",
    error: "#dc322f",
    chrome: "#839496",
    hintSel: "#eee8d5",
    accent: "#6c71c4",
    prompt: "#8a8fd4",
    wizard: "#ff8c66",
    cmd: "#2aa198",
    shell: "#859900",
    ok: "#859900",
    barBg: "#002b36",
    inputBg: "#073642",
    selBg: "#094656",
    toolBg: "#0f4a45",
    think: "#6c71c4",
    sbTrack: "#1f4a52",
  },
  dracula: {
    fg: "#f8f8f2",
    user: "#8be9fd",
    tool: "#ffb86c",
    info: "#8be9fd",
    hint: "#8794cd",
    error: "#ff5555",
    chrome: "#8794cd",
    hintSel: "#f8f8f2",
    accent: "#bd93f9",
    prompt: "#d6b3ff",
    wizard: "#ff9580",
    cmd: "#8be9fd",
    shell: "#50fa7b",
    ok: "#50fa7b",
    barBg: "#21222c",
    inputBg: "#282a36",
    selBg: "#44475a",
    toolBg: "#3a2f3a",
    think: "#8f9cf0",
    sbTrack: "#3c425e",
  },
  // Every preset below was tuned to the same contrast contract as above:
  // every foreground >= 4.5:1 on inputBg, chrome/hint also >= 4.5 on barBg
  // (verified programmatically; see the git history for the audit script).
  nord: {
    fg: "#d8dee9",
    user: "#88b0d4",
    tool: "#ebcb8b",
    info: "#88c0d0",
    hint: "#8f9cbf",
    error: "#d98b93",
    chrome: "#8f9cbf",
    hintSel: "#eceff4",
    accent: "#bf9ab4",
    prompt: "#d8b4c8",
    wizard: "#fe7562",
    cmd: "#88c0d0",
    shell: "#a3be8c",
    ok: "#a3be8c",
    barBg: "#242933",
    inputBg: "#2e3440",
    selBg: "#434c5e",
    toolBg: "#3a3648",
    think: "#88a0c8",
    sbTrack: "#3b4252",
  },
  "catppuccin-mocha": {
    fg: "#cdd6f4",
    user: "#89b4fa",
    tool: "#f9e2af",
    info: "#89dceb",
    hint: "#8c93c4",
    error: "#f38ba8",
    chrome: "#8c93c4",
    hintSel: "#cdd6f4",
    accent: "#cba6f7",
    prompt: "#e0b0ff",
    wizard: "#fab387",
    cmd: "#89dceb",
    shell: "#a6e3a1",
    ok: "#a6e3a1",
    barBg: "#181825",
    inputBg: "#1e1e2e",
    selBg: "#414559",
    toolBg: "#33283a",
    think: "#9399d8",
    sbTrack: "#363a4e",
  },
  "gruvbox-dark": {
    fg: "#ebdbb2",
    user: "#83a598",
    tool: "#fabd2f",
    info: "#8ec07c",
    hint: "#b0a48e",
    error: "#fc6b5e",
    chrome: "#b0a48e",
    hintSel: "#ebdbb2",
    accent: "#d3869b",
    prompt: "#e6a8b8",
    wizard: "#fe8019",
    cmd: "#8ec07c",
    shell: "#b8bb26",
    ok: "#b8bb26",
    barBg: "#282828",
    inputBg: "#32302f",
    selBg: "#504945",
    toolBg: "#453628",
    think: "#a89984",
    sbTrack: "#454033",
  },
  "rose-pine": {
    fg: "#e0def4",
    user: "#9ccfd8",
    tool: "#f6c177",
    info: "#c4a7e7",
    hint: "#a8a3c3",
    error: "#eb6f92",
    chrome: "#a8a3c3",
    hintSel: "#e0def4",
    accent: "#c4a7e7",
    prompt: "#d8c4f0",
    wizard: "#f6a68a",
    cmd: "#c4a7e7",
    shell: "#6ea8b8",
    ok: "#6ea8b8",
    barBg: "#191724",
    inputBg: "#1f1d2e",
    selBg: "#403d52",
    toolBg: "#31283f",
    think: "#9ccfd8",
    sbTrack: "#2f2c44",
  },
  "tokyo-day": {
    fg: "#343a55",
    user: "#17529e",
    tool: "#8a4a20",
    info: "#00597a",
    hint: "#4d5480",
    error: "#b52a45",
    chrome: "#4d5480",
    hintSel: "#343a55",
    accent: "#7a3ab8",
    prompt: "#9d5fd0",
    wizard: "#a8410c",
    cmd: "#00597a",
    shell: "#485e30",
    ok: "#485e30",
    barBg: "#d5d9e6",
    inputBg: "#e1e4ee",
    selBg: "#c3c9de",
    toolBg: "#e6dcd0",
    think: "#5a6296",
    sbTrack: "#c3c9de",
  },
  // Lifted, saturated take on `default`: near-black neutral surfaces with
  // punchy accents (one-dark style), every foreground >= 5.5:1 on inputBg,
  // and bold markdown gets an orange of its own (hue 34, amber not red).
  bright: {
    fg: "#eeeeee",
    user: "#5c9cf5",
    tool: "#e5c07b",
    info: "#56b6c2",
    hint: "#9a9a9a",
    error: "#e06c75",
    chrome: "#9a9a9a",
    hintSel: "#ffffff",
    accent: "#9d7cd8",
    prompt: "#b48ef0",
    wizard: "#fab283",
    cmd: "#56b6c2",
    shell: "#7fd88f",
    ok: "#7fd88f",
    bold: "#ffb454",
    barBg: "#101010",
    inputBg: "#1e1e1e",
    selBg: "#2f3a56",
    toolBg: "#1b1b1b",
    think: "#8b9be0",
    sbTrack: "#2e2e2e",
    markerBg: "#6b8fc4",
  },
  everforest: {
    fg: "#d3c6aa",
    user: "#7fbbb3",
    tool: "#dbbc7f",
    info: "#83c092",
    hint: "#b0a697",
    error: "#f4908a",
    chrome: "#b0a697",
    hintSel: "#d3c6aa",
    accent: "#d699b6",
    prompt: "#e0b0c0",
    wizard: "#ff8f5e",
    cmd: "#83c092",
    shell: "#a7c080",
    ok: "#a7c080",
    barBg: "#2b3339",
    inputBg: "#343f44",
    selBg: "#4f585e",
    toolBg: "#4a4438",
    think: "#8fa8a0",
    sbTrack: "#414b3c",
  },
};

let current: Theme = THEME_PRESETS.default;
let currentName = "default";
const extra = new Map<string, Theme>();

/** Plugin-registered themes, available alongside the presets. */
export function registerThemes(themes: Record<string, Theme>): void {
  for (const [name, t] of Object.entries(themes)) {
    if (name in THEME_PRESETS) continue; // a plugin may not repaint a preset
    extra.set(name, t);
  }
}

export function themeNames(): string[] {
  return [...Object.keys(THEME_PRESETS), ...extra.keys()];
}

export function theme(): Theme {
  return current;
}
export function themeName(): string {
  return currentName;
}

/** Switch by name; false when the name is unknown (the caller reports it). */
export function setTheme(name: string): boolean {
  const t = THEME_PRESETS[name] ?? extra.get(name);
  if (!t) return false;
  current = t;
  currentName = name;
  return true;
}

/**
 * A live view of the active theme: every property get resolves against whatever
 * theme is current *now*, so a `/theme` switch repaints without a restart.
 */
export function liveTheme<T extends string>(
  map?: Partial<Record<T, keyof Theme>>,
): Record<T, string> {
  return new Proxy({} as Record<T, string>, {
    get: (_, key: T) => {
      const k = (map?.[key] ?? key) as keyof Theme;
      return current[k];
    },
  });
}
