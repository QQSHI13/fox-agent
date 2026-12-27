# fox-agent themes and TUI

## Themes

A theme is a record of named colors (`fg`, `dim`, `accent`, `user`, `think`, `tool`, `error`, `selBg`, ... — full shape in `src/tui/themes.ts`, `Theme` interface). Built-in presets live in `THEME_PRESETS` in the same file: `default`, `light`, `mono`, `solarized-dark`, `dracula`, `nord`, `catppuccin-mocha`, `gruvbox-dark`, `rose-pine`, `tokyo-day`, `everforest`.

- Switch: `/theme` (searchable chooser) or `/theme <name>`; saves to the global config.
- Custom themes come from plugins (`FoxPlugin.themes`, keyed by name) — see the plugins doc. `theme = "<name>"` in config selects one; `registerThemes` makes it available.
- A plugin may not repaint a preset name (`registerThemes` skips names already in `THEME_PRESETS`).
- No config-file theme definition (TOML colors) exists yet — custom looks go through a plugin module.
- The input dock's `❯` prefix is one glyph for every mode; mode is carried by color, never by the character. `prompt` is the normal arrow, `cmd` a leading `/`, `shell` a leading `!`, and `wizard` the same `❯` while a question wizard owns the dock. A new `wizard` value must stay distinguishable from `hint` (grey), `fg` (normal text), `cmd`, `shell` and `prompt` — `test/themes.test.ts` enforces contrast ≥ 4.5:1 on `inputBg` plus a perceptual (OKLab) distance from each.

## TUI behavior facts (the ones that matter when debugging)

- Frame loop is O(window): only the visible slice of the transcript renders per frame; counts come from a per-item cache.
- The viewport is virtualized: `rows[0]` is an absolute row offset, painting maps window rows to screen rows via `winOffset`. Scroll-to-top (Home) clamps `scrollTop` to `[0, total - vh]`; stick-to-bottom wins when clamped to the max.
- Status bar segments drop whole segments left-to-right on narrow terminals; the dock (input area) never truncates mid-text. `statusBar` config: space-separated segment names (default `cwd provider model ctx cost`); plugins contribute extra names via `statusSegments` (return `null` to hide the slot).
- Selection is a re-style over painted cells (drag with mouse), never a second text pass.
- Scrollbar paints only on overflow, in the last column; tool rows leave that column free so the track shows through.
- `ctx` markers `[N]` in the transcript are stable node ids; `[mN]`-style inline markers in text are display aliases of the same ids. `contextMarkers = false` hides them (display only).
- Mouse is button-event tracking: click folds/unfolds on **release**, drag selects and copies on release, ctrl+c copies a live selection instead of interrupting.

## Keybindings (default)

`enter` send · `ctrl+t` expand/fold all · `ctrl+up` withdraw last queued message · `ctrl+s` steer (inject after current tool) · `esc` interrupt turn (or clear selection) · `pgup/pgdn` page · `home/end` top/bottom of transcript · `ctrl+c` cancel picker/box, twice to exit · `!cmd` shell mode (first char) · `/cmd` slash command (first char) · `@path` mention inlines a file.

### TUI regions (pull model)

A plugin region's `paint(p)` is a pure function of what it reads: it runs at
registration and again whenever a `regionSignal` it read during the previous run
changed. The plane is cleared before every call, so paint the whole region. Read
`p.w`/`p.h`/`p.contentW` to subscribe to resizes and scrollbar/appearance changes;
`p.dockTop` is the first row the input dock occupies (anchor panels there rather
than `h - 1 - boxH`). Returning `false` does NOT hide a region — just don't draw.
Creating a `regionSignal` inside `paint()` gives you a fresh signal each run, so
create it in module scope.

## Where slash commands live

`COMMANDS` in `src/commands.ts` is the single source: the hint popup, `/help`, and argument parsing all derive from it. A TUI-only interactive step rides `CommandResult` (`picker`, `prompt`, `task`, `ephemeral`); plugin commands go through the same path, so a plugin command behaves like a native one. A name colliding with a built-in never fires (warned at registry build).
