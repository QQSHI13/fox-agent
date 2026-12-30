/**
 * Transcript text selection: cell columns <-> string offsets, and extraction.
 *
 * Kept separate from `app.ts` because it is the only part of selection that can
 * be wrong in a way tests can catch — everything else is paint and mouse
 * plumbing. The subtlety it exists for is that a screen column is NOT a string
 * index: `charWidth` gives CJK and emoji two cells, so a drag over 4 cells of
 * "日本語" covers two characters, not four. Every offset here is therefore a
 * *cell* column, mapped through the row's own width table.
 */
import { charWidth } from "./screen.ts";
import type { Seg } from "./wrap.ts";

/** A point in the transcript: absolute row index, and a 0-based cell column. */
export interface Anchor {
  row: number;
  col: number;
}

/**
 * A row's plain text plus, per cell column, the string range that cell renders.
 * `start[c]`/`end[c]` bracket the character occupying column `c`; a wide
 * character owns two columns that both point at the same range.
 */
export interface RowCells {
  text: string;
  start: number[];
  end: number[];
}

/**
 * Per-segs memo. A row's `segs` array is immutable once rendered (the row
 * cache keeps it; nothing mutates it), so its cells are a pure function of the
 * array's identity. Without the memo a selection drag rebuilt the table for
 * every selected row on EVERY frame: measured 70.8 ms for 200 frames x 40
 * rows. WeakMap, so rows dropped from the row cache are collected with it.
 */
const cellsCache = new WeakMap<readonly Seg[], RowCells>();

export function rowCells(segs: Seg[]): RowCells {
  const hit = cellsCache.get(segs);
  if (hit) return hit;
  let text = "";
  const start: number[] = [];
  const end: number[] = [];
  for (const seg of segs) {
    for (const ch of seg.t) {
      const cw = charWidth(ch.codePointAt(0)!);
      // Zero-width code points (combining marks, VS16, ZWJ) attach to the
      // previous cell in the painter now, so they stay on this cell's text
      // span too — the copied text keeps the accented/emoji character intact.
      if (cw === 0) {
        if (text.length > 0) {
          text += ch;
          if (start.length) end[end.length - 1] = text.length;
        }
        continue;
      }
      const from = text.length;
      text += ch;
      for (let i = 0; i < cw; i++) {
        start.push(from);
        end.push(text.length);
      }
    }
  }
  const out = { text, start, end };
  cellsCache.set(segs, out);
  return out;
}

/** Selection endpoints in reading order, whichever way the drag went. */
export function orderSel(a: Anchor, b: Anchor): [Anchor, Anchor] {
  if (a.row < b.row || (a.row === b.row && a.col <= b.col)) return [a, b];
  return [b, a];
}

/**
 * The highest cell column holding a glyph inside the row's non-whitespace
 * prefix, or -1 when the row paints only blanks.
 *
 * Rows are not always as wide as their text: padding cells are real painted
 * cells, so `width` counts them — right for layout, wrong for a selection.
 *
 * This asks "is this cell inside the trimmed text", NOT "is this cell's slice
 * whitespace". The difference is not stylistic: `/[\s]/.test("")` is FALSE, so
 * any cell whose slice came back empty (`start[c] === end[c]`, which a renderer
 * can produce for a zero-width glyph or the continuation cell of a wide one)
 * was reported as content and pinned the boundary to the row's full width —
 * which is exactly how a multi-line selection lit every earlier line out to
 * the right edge instead of stopping at the end of its own text.
 */
function lastContentCol(cells: RowCells): number {
  // the length of the text with trailing whitespace removed; a cell belongs to
  // the content iff it STARTS before that offset. Comparing offsets rather than
  // re-testing each slice cannot be fooled by an empty or split range.
  const contentLen = cells.text.replace(/\s+$/, "").length;
  if (!contentLen) return -1;
  for (let c = cells.start.length - 1; c >= 0; c--) {
    if (cells.start[c] < contentLen) return c;
  }
  return -1;
}

/**
 * The cell columns of `row` that fall inside the selection, inclusive — or null
 * when the row is outside it, or inside it but has nothing painted there.
 * Used by the painter to re-style, and by extraction to slice.
 *
 * A span stops at the row's last non-whitespace cell, not at its painted width.
 * The two differ because padded rows (code blocks, table cells) carry trailing
 * spaces: highlighting them lit a multi-line selection out to the right edge of
 * the block instead of to the end of the line's text, while `extractSelection`
 * was already trimming that whitespace off the copied text — so the screen
 * claimed to select characters the clipboard never received. Clamping here to
 * the same boundary extraction uses is what makes highlight and copy one fact
 * instead of two that disagree.
 */
export function selRangeForRow(
  row: number,
  a: Anchor,
  b: Anchor,
  cells: RowCells,
): { from: number; to: number } | null {
  const [s, e] = orderSel(a, b);
  if (row < s.row || row > e.row) return null;
  const width = cells.start.length;
  if (!width) return null;
  const from = row === s.row ? s.col : 0;
  // middle rows of the span want "to the end of the text"; the final row wants
  // the drag endpoint — but neither may run past the content into padding
  const wanted = row === e.row ? e.col : width - 1;
  const contentEnd = lastContentCol(cells);
  if (contentEnd < 0) return null; // nothing but padding: no highlight, no text
  const to = Math.min(wanted, contentEnd);
  const lo = Math.max(0, from);
  const hi = Math.min(width - 1, to);
  if (lo > hi) return null;
  return { from: lo, to: hi };
}

/**
 * The text a selection covers, ready for the clipboard.
 *
 * Trailing whitespace is dropped per line: transcript rows are padded by
 * wrapping, and a paste full of invisible trailing spaces is worse than useless.
 * Rows the selection touches but which hold no text still produce a line, so
 * blank lines between paragraphs survive the round trip.
 */
export function extractSelection(rows: Seg[][], a: Anchor, b: Anchor): string {
  const [s, e] = orderSel(a, b);
  const out: string[] = [];
  for (let r = Math.max(0, s.row); r <= e.row && r < rows.length; r++) {
    const cells = rowCells(rows[r]);
    const range = selRangeForRow(r, s, e, cells);
    if (!range) {
      out.push("");
      continue;
    }
    out.push(
      cells.text
        .slice(cells.start[range.from], cells.end[range.to])
        .replace(/[ \t]+$/, ""),
    );
  }
  // leading/trailing blank rows are an artifact of where the drag stopped
  while (out.length && !out[0]) out.shift();
  while (out.length && !out[out.length - 1]) out.pop();
  return out.join("\n");
}

/**
 * How far the pointer must move before a press counts as a drag rather than a
 * tap. One cell is a slip (a shaky hand, a trackpad); two is intent.
 */
export const DRAG_SLOP = 2;

/**
 * The cell-column range of the "word" around `col`, for double-click select.
 *
 * Word class follows terminal convention: letters/numbers/underscore run
 * together, other non-space characters run together, whitespace belongs to
 * no word.
 */
export function wordRangeAt(
  cells: RowCells,
  col: number,
): { from: number; to: number } | null {
  const width = cells.start.length;
  if (!width || col < 0 || col >= width) return null;
  const chAt = (c: number) => cells.text.slice(cells.start[c], cells.end[c]);
  const cls = (ch: string) =>
    /\s/.test(ch) ? 0 : /[\p{L}\p{N}_]/u.test(ch) ? 1 : 2;
  const c0 = cls(chAt(col));
  if (c0 === 0) return null;
  let from = col;
  let to = col;
  while (from > 0 && cls(chAt(from - 1)) === c0) from--;
  while (to < width - 1 && cls(chAt(to + 1)) === c0) to++;
  return { from, to };
}

/** What a mouse gesture turned out to mean, once it is over. */
export type Gesture =
  | { kind: "none" }
  /** the pointer moved: extend the selection to here */
  | { kind: "extend" }
  /** button came up after moving: the selection is final */
  | { kind: "copy" }
  /** button came up where it went down: this was a click after all */
  | { kind: "click" };

export interface PressState {
  x: number;
  y: number;
  moved: boolean;
  /** the press landed in the input dock: drags select input text, not transcript */
  input?: boolean;
  /** the press landed on the scrollbar strip: drags scrub the scroll position */
  scrollbar?: boolean;
}

/**
 * Decide what a press/drag/release sequence means.
 *
 * This exists as a pure function because it *is* the bug the user reported:
 * "you can't drag within thinking box as it collapses on first touch, not
 * loosen touch". The old code toggled on button-DOWN, so a drag both collapsed
 * the box and lost its own start point. Two rules fix it, and both are checked
 * here rather than by eye:
 *
 *   1. Button-down decides nothing. A press only becomes a click when the
 *      button comes back up without having moved.
 *   2. A gesture that moved never clicks. Dragging across a collapsible item
 *      must select text and leave the item exactly as it was.
 */
export function gestureFor(
  action: "down" | "drag" | "up",
  press: PressState | null,
  x: number,
  y: number,
): Gesture {
  if (action === "down") return { kind: "none" }; // rule 1: pressing decides nothing
  if (!press) return { kind: "none" }; // motion or release with no press: not ours
  const moved =
    press.moved || Math.abs(x - press.x) + Math.abs(y - press.y) >= DRAG_SLOP;
  if (action === "drag") return moved ? { kind: "extend" } : { kind: "none" };
  return moved ? { kind: "copy" } : { kind: "click" }; // rule 2
}
