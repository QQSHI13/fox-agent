// styled text segments + width-aware word wrapping
//
// This module is THE wrapping kernel for the whole TUI. Everything that has to
// put text into a fixed number of columns goes through `wrapSegs` (styled) or
// `wrapText` (plain) — the transcript, streaming and think bodies, markdown
// table cells and code fences, the input dock, the question wizard, and plugin
// screen regions. It used to be four independent implementations with four
// different rules for spaces and for the wrap column, which is exactly the kind
// of drift that produces "the caret is one cell off" bugs: the dock's copy
// dropped overflow spaces while the caret math counted them.
//
//   transcript / bodies   wrapSegs(segs, width)                  spaces collapse
//   editor buffer        wrapText(text, width, {lossless:true})  nothing is lost
//   right gutter         {reserve: n}                            wraps at width-n
//   indentation matters  {keepLeadSpaces: true}
import { charWidth } from "./screen.ts";

export interface Seg {
  t: string;
  fg?: string;
  bg?: string;
  bold?: boolean;
  italic?: boolean;
  /** strikethrough (~~text~~) — SGR 9/29 at flush time */
  strike?: boolean;
  /** hyperlink target: rendered as an OSC 8 hyperlink, never printed as text */
  href?: string;
}

export interface WrapOpts {
  /**
   * Keep leading spaces on the first produced line. The default suppresses
   * them: at the start of a *rendered* block they are markdown layout noise.
   * Anything that must round-trip its input (the editor, a think body wrapped
   * one source line at a time) sets this — a line-by-line wrap with the flag on
   * is byte-identical to wrapping the whole text at once.
   */
  keepLeadSpaces?: boolean;
  /**
   * Never drop a character. A run of spaces that does not fit carries over to
   * the next line instead of being truncated.
   *
   * Off by default: for rendered prose the excess spaces at a soft break are
   * invisible, and collapsing keeps the ragged right edge tidy. ON for any
   * caller whose output must correspond 1:1 to its input — the editor (the
   * caret is computed from the buffer, so a dropped space shifts every later
   * column) and pasted code, where indentation is the content.
   */
  lossless?: boolean;
  /**
   * Columns reserved on the right — a `[N]` gutter, a scrollbar strip, a
   * table cell's padding. Wrapping happens at `width - reserve`, so the caller
   * that OWNS the reserve says how much to give up instead of every call site
   * subtracting its own `width - 1` (the five-places bug layout.ts documents).
   */
  reserve?: number;
  /**
   * Use the last column. Rendered text leaves it empty by default (a ragged
   * right edge reads better and never touches the neighbouring region); an
   * editor box, a table cell or a plugin panel that paints its own border
   * wants the whole width and sets this.
   */
  exactWidth?: boolean;
  /**
   * Extra columns the FIRST output line gives up, on top of `reserve`. The
   * transcript's `[N]` chip only borrows line 1: that line starts after the
   * chip's gutter while every later line starts at the usual margin and may use
   * the full width. Passing the gutter here makes the wrap hang under the chip
   * instead of wrapping every continuation line short by the chip's width.
   */
  firstReserve?: number;
  /**
   * Extra columns each line after the first gives up. A fenced code row is
   * wrapped once but its continuation rows get a `│ ` gutter re-stamped on
   * them, so those rows must leave the two columns it will occupy.
   */
  contReserve?: number;
}

// Display width of a string. ASCII is the bulk of every transcript and the
// wrap loop's common case, so it is a tight charCodeAt scan; anything else
// falls back to the shared `charWidth` table (the same one the screen, the
// editor and the selection use — two width models in one grid is how the
// caret and the text end up disagreeing about a wide glyph).
const strWidth = (t: string): number => {
  let n = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    if (c >= 0x20 && c < 0x7f) {
      n++;
      continue;
    }
    if (c < 0x80) {
      n += charWidth(c);
      continue;
    }
    const cp = t.codePointAt(i)!;
    if (cp > 0xffff) i++; // astral: consume the low surrogate too
    n += charWidth(cp);
  }
  return n;
};

// CJK text has no spaces, so a line may break between glyphs — otherwise a
// Chinese paragraph is ONE unbreakable word and word-wrap pushes it to a fresh
// line, leaving the rest of the previous line (and any English before it)
// blank. Two UAX #14 basics keep the result readable: a line never OPENS with
// closing punctuation and never ENDS with an opening bracket.
const CJK_OPEN = "（「『【〔《〈［｛";
const CJK_CLOSE = "，。、；：？！）」』】〕》〉］｝…";
const isCjk = (cp: number): boolean =>
  (cp >= 0x1100 && cp <= 0x115f) ||
  (cp >= 0x2e80 && cp <= 0xa4cf) ||
  (cp >= 0xac00 && cp <= 0xd7a3) ||
  (cp >= 0xf900 && cp <= 0xfaff) ||
  (cp >= 0xfe30 && cp <= 0xfe4f) ||
  (cp >= 0xff00 && cp <= 0xff60) ||
  (cp >= 0xffe0 && cp <= 0xffe6) ||
  (cp >= 0x20000 && cp <= 0x2fffd) ||
  (cp >= 0x30000 && cp <= 0x3fffd);
const canBreakBefore = (prev: number, cp: number): boolean =>
  (isCjk(prev) || isCjk(cp)) &&
  !CJK_CLOSE.includes(String.fromCodePoint(cp)) &&
  !CJK_OPEN.includes(String.fromCodePoint(prev));

/**
 * Wrap `segs` to visual lines (greedy, width-aware).
 *
 * `rawEnds` (optional) records, per output line, how many INPUT segs were
 * fully consumed by the time the line ENDED — a line may START mid-seg
 * (long segs split across lines), so a line's raw range is
 * [prevEnd, rawEnds[i]) in input-seg units plus possibly a prefix of
 * rawSegs[prevEnd]. Callers using ranges for incremental re-wrap must only
 * reuse lines whose range ENDS at a raw boundary (rawEnds[i] > rawEnds[i-1]
 * means this line finished a seg; ending mid-seg is fine as long as the
 * NEXT line starts at the same raw index — see rows.ts).
 *
 * Widths come from `charWidth` (the same table the screen, the editor and the
 * selection use), not Bun.stringWidth: two width models in one grid is how the
 * caret and the text end up disagreeing about a wide glyph.
 */
export function wrapSegs(
  segs: Seg[],
  width: number,
  rawEnds?: number[],
  opts?: WrapOpts,
): Seg[][] {
  const reserve = Math.max(0, opts?.reserve ?? 0);
  // a wrap column below 4 is unusable; the floor also keeps the "lone oversized
  // word" branch from looping without progress on a 0- or 1-column budget
  const cols = Math.max(4, width - reserve);
  // per-line budget: a caller may paint a gutter into the first row only (the
  // [N] chip) or into every continuation row (a code fence's `│ `)
  const firstReserve = Math.max(0, opts?.firstReserve ?? 0);
  const contReserve = Math.max(0, opts?.contReserve ?? 0);
  const colsNow = (): number => {
    const extra = out.length === 0 ? firstReserve : contReserve;
    return extra ? Math.max(4, width - reserve - extra) : cols;
  };
  const fitNow = (): number => {
    const c = colsNow();
    return opts?.exactWidth ? c : c - 1;
  };
  const leadKept = !!opts?.keepLeadSpaces;
  const lossless = !!opts?.lossless;
  const out: Seg[][] = [];
  let line: Seg[] = [];
  let lineW = 0;
  let rawIdx = 0; // input segs fully consumed so far

  const push = (seg: Seg, w: number) => {
    line.push(seg);
    lineW += w;
  };
  const newline = () => {
    out.push(line);
    if (rawEnds) rawEnds.push(rawIdx);
    line = [];
    lineW = 0;
  };
  // Break before the next glyph. A line that has already reached the wrap
  // column takes its break FIRST (that is where a full-bleed row ends), so the
  // caret at the end of such a row maps to the next row's column 0 instead of a
  // column past the box — see inputwrap.ts's caret rule.
  const breakIfFull = (): boolean => {
    if (lineW >= colsNow()) {
      newline();
      return true;
    }
    return false;
  };

  for (const raw of segs) {
    const parts = raw.t.split(/(\n| +)/);
    for (const part of parts) {
      if (!part) continue;
      if (part === "\n") {
        newline();
        continue;
      }
      if (part.charCodeAt(0) === 32) {
        if (lossless) {
          // Carry the overflow instead of dropping it. Dropping made the
          // painted text a lossy projection of the input: every discarded
          // space shifted a later column, and a caller that maps a buffer index
          // to a painted column (the editor's caret) drifted left and never
          // came back.
          let rest = part;
          while (rest) {
            if (breakIfFull()) continue; // an empty row always has room
            const room = colsNow() - lineW;
            const chunk = rest.slice(0, room);
            addSpaces(raw, chunk);
            rest = rest.slice(chunk.length);
            if (rest) newline();
          }
        } else {
          const room = colsNow() - lineW;
          const sp = Math.min(part.length, Math.max(0, room));
          if (sp > 0 && (leadKept || line.length > 0 || out.length > 0))
            addSpaces(raw, " ".repeat(sp));
        }
        continue;
      }
      let word = part;
      // Width of the REMAINING word, kept current as `take` consumes a prefix.
      // Re-measuring the whole remaining word every pass made this O(n^2) for a
      // long unbreakable token (a 160k-char JSON/base64 blob measured 4.8 s):
      // each pass re-walked every character it was not going to use.
      let ww = strWidth(word);
      for (;;) {
        if (lineW + ww <= fitNow()) {
          // `ww` is already this word's width — re-measuring it here was a
          // second full scan of every word in the document.
          push({ ...raw, t: word }, ww);
          break;
        }
        // The word does not fit what is left of this line. Two very different
        // cases, and the old code treated them the same:
        //
        //   - it WOULD fit on a fresh line: break before it, so the word stays
        //     whole (normal word wrap, and the ragged right edge it implies);
        //   - it is OVERSIZED — longer than a whole line (a path, a URL, a JSON
        //     blob, an unbroken CJK run). A fresh line does not help it either,
        //     so breaking first only threw away the rest of the current line.
        //     Fill that space with the token's first characters instead.
        //
        // The second case was the reported bug: prose ending in spaces followed
        // by a no-space block left the tail of the prose line blank.
        //
        // A CJK run is neither: it has no spaces, yet every glyph boundary is a
        // legal break, so it takes the room that is left instead of jumping to
        // a fresh line (which left "a few english words" alone on its line).
        const room = fitNow() - lineW;
        const hard = ww > fitNow(); // no fresh line could hold this word whole
        const cut = room > 0 ? cutPrefix(word, room, hard) : null;
        if (cut) {
          push({ ...raw, t: word.slice(0, cut.at) }, cut.w);
          newline();
          word = word.slice(cut.at);
          ww -= cut.w;
          if (!word) break;
          continue;
        }
        if (line.length === 0) break; // a whole line is free and it still does not fit: cannot make progress
        newline();
      }
    }
    rawIdx++; // this input seg is fully distributed (possibly across lines)
  }
  if (line.length || !out.length) {
    out.push(line);
    if (rawEnds) rawEnds.push(rawIdx);
  }
  return out;

  /**
   * Longest prefix of `word` that fits `room`, cut at a legal break. `hard`
   * (the word is wider than a whole line) allows cutting inside an unbreakable
   * token; otherwise only a CJK glyph boundary is a cut point and `null` means
   * "push the whole word to the next line".
   */
  function cutPrefix(
    word: string,
    room: number,
    hard: boolean,
  ): { at: number; w: number } | null {
    let w = 0;
    let at = 0;
    // the last two glyphs that fit, so an illegal break can back off one
    let prev = { at: 0, w: 0, cp: 0 };
    let back = { at: -1, w: 0, cp: 0 };
    let n = 0;
    while (at < word.length) {
      const cp = word.codePointAt(at)!;
      const cw = cp >= 0x20 && cp < 0x7f ? 1 : charWidth(cp);
      if (w + cw > room) break;
      back = prev;
      prev = { at, w, cp };
      w += cw;
      at += cp > 0xffff ? 2 : 1;
      n++;
    }
    if (at === word.length) return { at, w }; // the whole word fits after all
    if (n === 0) return null; // not even one glyph fits
    // The greedy break is illegal only when the glyph after it cannot OPEN the
    // next line — a closing ，。 or the tail of an opening （. Kinsoku shori:
    // push one glyph down so the punctuation is not stranded. A RUN of such
    // punctuation has no legal break anywhere, so the rule is dropped and the
    // line is cut at the column rather than left nearly empty.
    if (canBreakBefore(prev.cp, word.codePointAt(at)!))
      return { at, w };
    if (back.at > 0 && canBreakBefore(back.cp, prev.cp))
      return { at: back.at, w: back.w };
    return hard ? { at, w } : null;
  }

  function addSpaces(raw: Seg, text: string): void {
    if (!text) return;
    if (leadKept || line.length > 0 || out.length > 0)
      push({ ...raw, t: text }, text.length); // a run of spaces is one column each
  }
}

/**
 * Plain-text wrap: `wrapSegs` with one unstyled seg, joined back into strings.
 *
 * This is what an editor, a wizard header or a plugin panel wants — text in,
 * text out, no styling to carry around. It is the SAME kernel as the
 * transcript's, so a line that fits there fits here.
 */
export function wrapText(
  text: string,
  width: number,
  opts?: WrapOpts,
): string[] {
  const lines = wrapSegs([{ t: text }], width, undefined, opts);
  return lines.map((l) => l.map((s) => s.t).join(""));
}

/**
 * Wrap by words, collapsing every whitespace run to a single space — the
 * "prose" variant for text whose spacing carries no meaning (a question
 * wizard's header, a one-line summary). Newlines are whitespace here too, so
 * the result is one paragraph flowed into the column.
 */
export function wrapProse(text: string, width: number, reserve = 0): string[] {
  const cols = Math.max(4, width - reserve);
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (strWidth(next) <= cols) {
      cur = next;
      continue;
    }
    if (cur) lines.push(cur);
    if (strWidth(w) > cols) {
      // a single word longer than the column: hard-split it so nothing is lost
      let chunk = "";
      for (const ch of w) {
        if (strWidth(chunk + ch) > cols) {
          lines.push(chunk);
          chunk = ch;
        } else chunk += ch;
      }
      cur = chunk;
    } else cur = w;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}

// ---- editor geometry: buffer <-> (visual row, column) ----
//
// An editable buffer needs more than its rows: it needs to map a cursor index
// to the cell it paints at, and back. That lives here rather than in a second
// module because it is a property OF the wrap — the maps below are only exact
// when the wrap is lossless, so the two must not be able to drift apart into
// different files. The input dock is the only caller today, but a plugin panel
// with a text field, the wizard's multi-line answer, or a search box would use
// the same three functions.
//
// The wrap is LOSSLESS: every character of the buffer appears in exactly one
// row. That identity is the invariant caretPos and rowBufRange rely on.

export interface VisualRow {
  text: string;
  logical: number; // logical line index
  startCol: number; // display column where this visual row begins
  rowW: number; // this row's own display width (≤ maxCols; word-wrap leaves it short)
  index: number;
}

export interface InputLayout {
  rows: VisualRow[];
  logical: string[];
  lineStarts: number[]; // buf index where each logical line starts
  maxCols: number;
}

const widthOfChars = (t: string): number => {
  let n = 0;
  for (const ch of t) n += charWidth(ch.codePointAt(0)!);
  return n;
};

/**
 * Wrap every logical line of `text` into visual rows, and record where each
 * logical line starts in the buffer.
 *
 * A row's span is [startCol, startCol + rowW) in display columns of its
 * logical line. Nothing is ever consumed or dropped between rows, so the rows
 * of a line are exactly contiguous: next.startCol === startCol + rowW.
 */
export function buildInputLayout(text: string, maxCols: number): InputLayout {
  const logical = text.split("\n");
  const rows: VisualRow[] = [];
  const lineStarts: number[] = [];
  let idx = 0;
  for (let li = 0; li < logical.length; li++) {
    lineStarts.push(idx);
    // Count CODE POINTS, like the buffer (`tui.buf` is one entry per code
    // point) and `rowBufRange`'s `[...text]` indexing — UTF-16 length made
    // every line past an astral character (emoji) start too far right, so
    // clicks, up/down and selection landed on the wrong character.
    idx += [...logical[li]].length + 1;
    const parts = wrapText(logical[li], maxCols, {
      lossless: true,
      exactWidth: true,
      keepLeadSpaces: true,
    });
    let colAt = 0;
    for (const part of parts) {
      const partW = widthOfChars(part);
      rows.push({
        text: part,
        logical: li,
        startCol: colAt,
        rowW: partW,
        index: rows.length,
      });
      // no +1 for a consumed break space: the wrap drops nothing, so the next
      // row begins exactly where this one's painted text ends
      colAt += partW;
    }
  }
  return { rows, logical, lineStarts, maxCols };
}

/**
 * Map buffer index `cur` -> visual row + the column *within that row*.
 *
 * The row is the last one on the caret's logical line whose startCol is ≤ the
 * caret's column. That single rule covers all three cases the old
 * findIndex/fallback pair got wrong:
 *   - the caret inside a row's painted text (startCol ≤ col < startCol+rowW);
 *   - the caret at a row's END (col === startCol+rowW) — it must stay on THAT
 *     row, not jump to the next;
 *   - the caret past the end of a row for any other reason (a run of spaces
 *     that wrapped, an EOL) — it belongs to the row it is still past.
 * The old code matched only the first case and then fell back to the logical
 * line's LAST row, subtracting that row's startCol — so a caret at a wrap
 * boundary came out at a negative column (e.g. "aaaaaaaaaa bb" wrapped at 10:
 * col 10 -> row 1, startCol 11 -> colW -1, painted left of the text).
 */
export function caretPos(
  layout: InputLayout,
  cur: number,
  text: string,
): { visRow: number; colW: number } {
  const chars = [...text];
  let li = 0;
  let colW = 0;
  for (let i = 0; i < cur && i < chars.length; i++) {
    if (chars[i] === "\n") {
      li++;
      colW = 0;
    } else colW += charWidth(chars[i].codePointAt(0)!);
  }
  // last row of THIS line that starts at or before the caret column
  let visRow = -1;
  for (let i = 0; i < layout.rows.length; i++) {
    const r = layout.rows[i];
    if (r.logical !== li) continue;
    if (r.startCol <= colW) visRow = i;
    else break; // rows of a line are ordered by startCol
  }
  if (visRow < 0) {
    // no row starts before the caret (cannot happen for a non-empty line);
    // fall back to the line's first row, or the layout's last when the line
    // has no rows at all
    visRow = layout.rows.findIndex((r) => r.logical === li);
    if (visRow < 0) visRow = layout.rows.length - 1;
  }
  return { visRow, colW: colW - layout.rows[Math.max(0, visRow)].startCol };
}

/**
 * Buffer-index range one visual row covers (the newline excluded, the row's
 * own spaces included — the range is exactly the painted text).
 */
export function rowBufRange(
  layout: InputLayout,
  v: number,
  text: string,
): [number, number] {
  const row = layout.rows[v];
  if (!row) return [0, 0];
  const chars = [...text];
  let i = layout.lineStarts[row.logical];
  let w = 0;
  while (i < chars.length && chars[i] !== "\n" && w < row.startCol) {
    w += charWidth(chars[i].codePointAt(0)!);
    i++;
  }
  const start = i;
  // the row spans its own width (rowW), not maxCols — word-wrap leaves it
  // short, and walking maxCols would run into the next row's text
  let w2 = 0;
  while (i < chars.length && chars[i] !== "\n" && w2 < row.rowW) {
    w2 += charWidth(chars[i].codePointAt(0)!);
    i++;
  }
  return [start, i];
}
