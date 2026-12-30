// immediate-mode cell screen with row-diff flushing
import type { Term } from "./term.ts";
import type { Style } from "../core/style.ts";

// Re-export so existing `import { type Style } from "./screen.ts"` keeps working.
export type { Style };

function rgb(hex?: string): number {
  if (!hex) return 0;
  const h = hex.replace("#", "");
  return (
    parseInt(
      h.length === 3
        ? h
            .split("")
            .map((c) => c + c)
            .join("")
        : h,
      16,
    ) || 0
  );
}

export function charWidth(cp: number): number {
  if (cp === 0) return 0;
  if (cp >= 0x20 && cp < 0x7f) return 1; // printable ASCII fast path
  if (
    (cp >= 0x0300 && cp <= 0x036f) ||
    (cp >= 0x200b && cp <= 0x200f) ||
    (cp >= 0xfe00 && cp <= 0xfe0f) ||
    cp === 0x20d7 ||
    cp === 0xfe0f ||
    // Emoji modifiers (skin tones), the combining enclosing keycap and the
    // variation selector-16 attach to the preceding glyph — counting them as
    // their own cells made 👍🏽 4 columns and 1️⃣ 3 columns.
    (cp >= 0x1f3fb && cp <= 0x1f3ff) ||
    cp === 0x20e3
  )
    return 0;
  if (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0xa4cf && cp !== 0x303f) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe30 && cp <= 0xfe4f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    // true emoji planes ONLY. 0x2600-0x27BF (misc symbols/dingbats: ✗ ✆ ❯ ❨
    // …) was tried here and is WRONG: those are East-Asian-AMBIGUOUS — most
    // terminals render them narrow, so counting them wide desyncs the grid
    // (the "❯ " prompt prefix collapsed and every dock x was off by one).
    // Regional indicators (U+1F1E6..1F1FF) are NOT listed: each is width 1 and
    // a flag pair is 2 total, matching terminals; hard-coding them wide gave
    // every flag 4 columns.
    (cp >= 0x1f300 && cp <= 0x1f5ff) || // misc symbols and pictographs
    (cp >= 0x1f600 && cp <= 0x1f64f) || // emoticons
    (cp >= 0x1f680 && cp <= 0x1f6ff) || // transport + map
    (cp >= 0x1f900 && cp <= 0x1f9ff) || // supplemental symbols
    (cp >= 0x1fa70 && cp <= 0x1faff) || // extended-A symbols
    (cp >= 0x20000 && cp <= 0x2fffd) ||
    (cp >= 0x30000 && cp <= 0x3fffd)
  )
    return 2;
  // Everything else: the tables above can never be exhaustive — the zero-width
  // gaps (combining marks past U+036F, U+FEFF, soft hyphen, VS15/17, format
  // chars) each made caret math count a cell the terminal never paints, which
  // displaced the input cursor one cell per such char. Bun.stringWidth carries
  // the real Unicode width tables; the fast paths keep the hot loops allocation-
  // free for ASCII, CJK and the common combining ranges.
  return Bun.stringWidth(String.fromCodePoint(cp));
}

export class Screen {
  // grid geometry — visible to Plane (same module, shared buffers); only
  // resize() mutates either
  w = 0;
  h = 0;
  private chars: (string | undefined)[] = [];
  private sty: Uint16Array = new Uint16Array(0);
  private prevHash: Float64Array = new Float64Array(0);
  /**
   * Rows whose content may differ from what was last composited/flushed.
   *
   * Without this, every frame cleared the whole grid, copied every plane
   * cell-by-cell and hashed every row — 24,000 cell copies to show a spinner
   * tick that changed one row. Measured at 120x40: 0.23 ms/frame, and 1.5 ms at
   * 300x90, against a 16.7 ms budget; the cost scaled with SCREEN AREA on every
   * frame whether or not anything changed.
   *
   * A row is the natural unit: flush already emits per row, and every write
   * primitive here knows which row it touched. So the frame cost becomes
   * "rows that changed", not "cells on screen".
   */
  private dirtyRows: Uint8Array = new Uint8Array(0);
  styles: Style[] = []; // visible to Plane (same module, shared style table)
  /**
   * `sgrOf(styles[i])`, memoized per interned style id.
   *
   * `flush()` runs per CELL and used to rebuild the escape string from the
   * Style object every time — measured 780 ms for 200 full frames x 4800 cells
   * against 55 ms with the memo. Style ids are append-only (sgr() returns the
   * same id for the same key forever), so the string is a pure function of the
   * id and can never go stale.
   */
  private sgrStr: string[] = [];
  private styleIdx = new Map<string, number>();
  /** interned id of the empty style, so cleared cells never inherit a stale one */
  private defSty = -1;
  /**
   * Memo for `(current style, background) -> restyled id`.
   *
   * Selection dragging restyles the same handful of style transitions across
   * hundreds of cells, and the transition only depends on the cell's current
   * style id plus the highlight background. Interning makes the result stable
   * for the life of the screen, so four slots cover the drag path without
   * allocating a map per restyle call.
   */
  private rsCur = new Int32Array(4).fill(-1);
  private rsBg: (string | undefined)[] = [
    undefined,
    undefined,
    undefined,
    undefined,
  ];
  private rsOut = new Int32Array(4).fill(-1);
  private rsNext = 0;
  private _lastDirty = false;
  /** href of the currently open OSC 8 hyperlink ("" = none) */
  private lastHref = "";
  /** compositing planes, keyed by name; bottom-most z composites first */
  private planes = new Map<string, Plane>();
  /**
   * Planes in ascending z, rebuilt only when the set changes.
   *
   * composite() runs once per frame and used to allocate-and-sort this array
   * every time (measured 0.5 us per call, but it is pure waste: the set is
   * `createPlane`/`dropPlane` only). Ties keep creation order — sort is stable
   * and the Map preserves insertion order.
   */
  private sortedPlanes: Plane[] | null = null;

  constructor(private term: Term) {}

  /** interned empty style — Plane uses it too (same module, shared table) */
  defaultStyle(): number {
    if (this.defSty < 0) this.defSty = this.sgr({});
    return this.defSty;
  }

  sgr(s: Style): number {
    // `faint` must be in the interning key (sgrOf emits \x1b[2m for it), or the
    // two styles collapse to one and the last one painted wins for both.
    const key = `${s.fg ?? ""}|${s.bg ?? ""}|${s.bold ? 1 : 0}|${s.italic ? 1 : 0}|${s.strike ? 1 : 0}|${s.faint ? 1 : 0}|${s.href ?? ""}`;
    let i = this.styleIdx.get(key);
    if (i === undefined) {
      i = this.styles.push(s) - 1;
      this.styleIdx.set(key, i);
      this.sgrStr[i] = sgrOf(s);
    }
    return i;
  }

  /**
   * Interned id of `styles[cur]` with its background replaced by `bg`.
   *
   * `restyle` calls this per cell; the repeated `{ ...cur, bg }` allocation and
   * template-string key lookup dominated a selection drag. Same `(cur, bg)`
   * always maps to the same interned style, so a small ring of recent
   * transitions is exact, not a heuristic.
   */
  restyleId(cur: number, bg: string): number {
    for (let i = 0; i < 4; i++) {
      if (this.rsOut[i] >= 0 && this.rsCur[i] === cur && this.rsBg[i] === bg)
        return this.rsOut[i];
    }
    const out = this.sgr({ ...(this.styles[cur] ?? {}), bg });
    const slot = this.rsNext;
    this.rsNext = (slot + 1) & 3;
    this.rsCur[slot] = cur;
    this.rsBg[slot] = bg;
    this.rsOut[slot] = out;
    return out;
  }

  resize(w: number, h: number) {
    const oldW = this.w;
    const oldH = this.h;
    this.w = w;
    this.h = h;
    this.chars = new Array(w * h).fill(undefined);
    this.sty = new Uint16Array(w * h).fill(this.defaultStyle());
    this.prevHash = new Float64Array(h).fill(NaN);
    // everything on screen is new after a resize
    this.dirtyRows = new Uint8Array(h).fill(1);
    this.lastHref = "";
    for (const p of this.planes.values()) p.realloc(oldW, oldH);
  }

  /**
   * Mark one row as needing a composite and a flush.
   *
   * Public because `Plane` (same module) also writes into the shared frame and
   * has to report what it touched; nothing outside this module calls it.
   */
  markRowDirty(y: number): void {
    if (y >= 0 && y < this.h) this.dirtyRows[y] = 1;
  }

  /** mark every row — a theme or size change invalidates the whole frame */
  markAllDirty(): void {
    this.dirtyRows.fill(1);
  }

  // ---- planes ----
  // Regions paint into their own cell buffers; composite() folds them into
  // the grid bottom-up. An UNDEFINED plane cell is transparent: the plane
  // below shows through. Correctness never depends on a region "clearing
  // what it painted last frame" — every plane is a complete picture of its
  // region, so one region's transitions can never wipe another's output.

  createPlane(name: string, z: number): Plane {
    const existing = this.planes.get(name);
    if (existing) return existing; // idempotent: same name, same plane
    const p = new Plane(name, z, this);
    this.planes.set(name, p);
    this.sortedPlanes = null;
    return p;
  }

  dropPlane(name: string): void {
    if (!this.planes.delete(name)) return;
    this.sortedPlanes = null;
    // Gone from the next composite — but only rows marked dirty are rebuilt, so
    // the whole grid has to be re-derived or the plane's last frame stays
    // composited in forever. That is the exact "a removed panel never clears"
    // failure the old rebuild-everything composite made impossible, and it is
    // why dropping a plane is the one place that pays for a full recomposite.
    this.markAllDirty();
  }

  hasPlane(name: string): boolean {
    return this.planes.has(name);
  }

  plane(name: string): Plane | undefined {
    return this.planes.get(name);
  }

  /** all plane names (debug + plane-lifecycle sweeps) */
  planeNames(): string[] {
    return [...this.planes.keys()];
  }

  /** fold every plane into the grid, bottom-most z first; ties by creation order */
  composite(): void {
    // Only rows marked dirty since the last composite are rebuilt. The rest of
    // the grid is already the correct product of the planes, so recomputing it
    // would be 24,000 cell copies to show a spinner tick that moved one row.
    //
    // A dirty row is still rebuilt from SCRATCH (reset, then every plane
    // bottom-up): that reset is what makes a row no plane covers show nothing
    // instead of keeping the previous frame's content, and it is why an
    // undefined plane cell still means "the plane below shows through".
    let dirtyCount = 0;
    for (let y = 0; y < this.h; y++) if (this.dirtyRows[y]) dirtyCount++;
    if (dirtyCount === 0) return; // nothing changed: the grid already IS the frame

    // A full repaint (scroll, resize, theme) is faster as ONE flat pass over
    // the whole buffer than as h per-row passes: measured 0.99 vs 1.41 ms at
    // 120x40 for a scroll. The per-row path only pays when few rows are dirty.
    if (dirtyCount * 4 >= this.h) {
      this.clearCells();
      for (const p of this.planesSorted()) {
        const pc = p.chars;
        const ps = p.sty;
        for (let i = 0; i < pc.length; i++) {
          const ch = pc[i];
          if (ch === undefined) continue;
          this.chars[i] = ch;
          this.sty[i] = ps[i];
        }
      }
      return;
    }

    const sorted = this.planesSorted();
    const def = this.defaultStyle();
    for (let y = 0; y < this.h; y++) {
      if (!this.dirtyRows[y]) continue;
      const base = y * this.w;
      for (let x = 0; x < this.w; x++) {
        this.chars[base + x] = undefined;
        this.sty[base + x] = def;
      }
      for (const p of sorted) {
        const pc = p.chars;
        const ps = p.sty;
        for (let x = 0; x < this.w; x++) {
          const i = base + x;
          const ch = pc[i];
          if (ch === undefined) continue; // transparent: lower plane shows through
          this.chars[i] = ch;
          this.sty[i] = ps[i];
        }
      }
    }
  }

  /** Planes bottom-up, cached until the set changes. */
  private planesSorted(): Plane[] {
    let sorted = this.sortedPlanes;
    if (!sorted) {
      sorted = [...this.planes.values()].sort((a, b) => a.z - b.z);
      this.sortedPlanes = sorted;
    }
    return sorted;
  }

  dims() {
    return { w: this.w, h: this.h };
  }

  clear() {
    this.clearCells();
    this.markAllDirty();
  }

  /**
   * Reset every cell to empty, without touching the damage map.
   *
   * Split from `clear()` so the full-repaint path in composite() can wipe the
   * buffer and keep its own dirty bookkeeping: calling clear() there would
   * re-mark every row dirty in the middle of consuming them.
   */
  private clearCells(): void {
    this.chars.fill(undefined);
    // styles too: a cell's style must come from THIS frame's fills, or text()
    // inheriting a background would pick up one from three frames ago
    this.sty.fill(this.defaultStyle());
  }

  /** Clear rows [y0, y1) to the default style — the region-paint primitive:
   *  a region re-derives into a CLEANED range, or shrunken content leaves
   *  stale cells that the row-hash diff happily reports as "unchanged". */
  clearRows(y0: number, y1: number) {
    const lo = Math.max(0, y0);
    const hi = Math.min(this.h, y1);
    for (let y = lo; y < hi; y++) {
      const base = y * this.w;
      for (let x = 0; x < this.w; x++) {
        this.chars[base + x] = undefined;
        this.sty[base + x] = this.defaultStyle();
      }
      this.dirtyRows[y] = 1;
    }
  }

  private rowHash(y: number): number {
    let h = 2166136261;
    const base = y * this.w;
    for (let x = 0; x < this.w; x++) {
      const ch = this.chars[base + x];
      // Three cell states are visually DIFFERENT and must not hash alike:
      //   undefined → transparent, so a lower plane shows through
      //   ""        → the second half of a wide glyph: nothing painted, but opaque
      //   " "       → a real space
      //
      // All three folded to 32 here (`ch ? codePointAt : 32` — "" is falsy, and
      // " " IS 32), so a row changing between them hashed identically and
      // flush() skipped it, leaving the previous glyphs on the terminal. Wide
      // characters are the only source of the "" state, which is why this
      // showed up as stale text around CJK and not around ASCII. Sentinel
      // values are above the Unicode ceiling (0x10FFFF) so no real character
      // can collide with them.
      const code =
        ch === undefined
          ? 0xffffffff
          : ch === ""
            ? 0xfffffffe
            : ch.codePointAt(0)!;
      h = (h ^ code) >>> 0;
      h = (h * 16777619) >>> 0;
      h = (h ^ this.sty[base + x]) >>> 0;
      h = (h * 16777619) >>> 0;
    }
    return h;
  }

  text(x: number, y: number, str: string, st: number): number {
    if (y < 0 || y >= this.h) return x;
    const want = this.styles[st] ?? {};
    let cx = x;
    let wrote = false;
    /**
     * Per-call memo for the background-merge path.
     *
     * `sgr()` builds a template-string key and does a Map lookup. Calling it per
     * CELL — which this did — made painting text over a FILLED row ten times the
     * cost of the same text on an empty one: measured 1.50 ms vs 0.15 ms for one
     * full 120x40 repaint. Every panel and every tool row fills first and writes
     * text second, so that was the common path, not an edge case. On a small
     * window the whole frame budget is 16 ms, and a busy screen repaints several
     * such rows per frame.
     *
     * The merged style depends only on (this call's style, the cell's existing
     * background). A filled row has ONE background, so the first character
     * resolves it and the rest reuse it. Two slots, because text over a filled
     * row can run onto an unfilled one and back — alternating backgrounds would
     * thrash a single slot on exactly that boundary.
     */
    let m1bg: string | undefined;
    let m1st = -1;
    let m2bg: string | undefined;
    let m2st = -1;
    // Cell that received the last base character: a zero-width follow-up
    // (combining mark, VS16, ZWJ) belongs ON that cell, not dropped — dropping
    // it turned "é" into "e" and "❤️" into "❤".
    let lastCell = -1;
    for (const ch of str) {
      const cw = charWidth(ch.codePointAt(0)!);
      if (cw === 0) {
        if (lastCell >= 0) {
          this.chars[lastCell] += ch;
          wrote = true;
        }
        continue;
      }
      if (cx >= this.w) break;
      const i = y * this.w + cx;
      // Text painted over a filled row keeps the fill's background: compositing
      // belongs in the grid, not in terminal SGR state that leaks sideways.
      let finalSt = st;
      if (!want.bg) {
        const curBg = (this.styles[this.sty[i]] ?? {}).bg;
        if (curBg) {
          if (curBg === m1bg) finalSt = m1st;
          else if (curBg === m2bg) finalSt = m2st;
          else {
            finalSt = this.sgr({ ...want, bg: curBg });
            m2bg = m1bg;
            m2st = m1st;
            m1bg = curBg;
            m1st = finalSt;
          }
        }
      }
      this.chars[i] = ch;
      this.sty[i] = finalSt;
      lastCell = i;
      wrote = true;
      if (cw === 2 && cx + 1 < this.w) {
        this.chars[i + 1] = "";
        this.sty[i + 1] = finalSt;
        cx += 2;
      } else {
        cx += cw;
      }
    }
    if (wrote) this.dirtyRows[y] = 1;
    return cx;
  }

  fillRow(y: number, x0: number, x1: number, st: number) {
    if (y < 0 || y >= this.h) return;
    const lo = Math.max(0, x0);
    const hi = Math.min(this.w, x1);
    if (hi <= lo) return;
    for (let x = lo; x < hi; x++) {
      const i = y * this.w + x;
      this.chars[i] = " ";
      this.sty[i] = st;
    }
    this.dirtyRows[y] = 1;
  }

  /**
   * Give cells [x0,x1) a background colour while keeping their own foreground.
   *
   * Selection highlighting needs this: `fillRow` would blank the text and a
   * single flat style index would flatten every colour in the range to one.
   * Empty cells inside the range are filled with a space so the highlight reads
   * as a continuous block rather than stopping at the last glyph — that is what
   * makes a multi-line selection look like a selection.
   */
  restyle(y: number, x0: number, x1: number, bg: string) {
    if (y < 0 || y >= this.h) return;
    const lo = Math.max(0, x0);
    const hi = Math.min(this.w, x1);
    if (hi <= lo) return;
    for (let x = lo; x < hi; x++) {
      const i = y * this.w + x;
      const ch = this.chars[i];
      if (ch === undefined) this.chars[i] = " ";
      // the continuation cell of a wide char carries "" and must stay that way,
      // but it still needs the highlight or the block gets holes in it
      this.sty[i] = this.restyleId(this.sty[i], bg);
    }
    this.dirtyRows[y] = 1;
  }

  flush(): boolean {
    let dirty = false;
    let out = "";
    for (let y = 0; y < this.h; y++) {
      // Only rows that some write marked are worth hashing. The hash is the
      // final guard (a write can set the bit and still produce identical
      // bytes), but scanning all `h` rows every frame was itself a cost that
      // scaled with screen area — measured 0.14 ms at 120x40.
      if (!this.dirtyRows[y]) continue;
      this.dirtyRows[y] = 0; // consumed; the next write re-arms it
      const hash = this.rowHash(y);
      if (hash === this.prevHash[y]) continue;
      dirty = true;
      this.prevHash[y] = hash;
      out += `\x1b[${y + 1};1H`;
      let runSgr = "";
      let line = "";
      let painted = 0;
      let physX = 0; // terminal cursor column within this row (cells can be sparse!)
      let lastEmitX = -1; // x of the last cell actually written
      // Set after a wide glyph: the NEXT cell re-anchors with an explicit CUP
      // even when contiguous. Pen-relative continuation assumes the terminal's
      // width table agrees with charWidth for that glyph; where it does not
      // (ambiguous symbols, emoji on older terminals) every later char in the
      // run lands one cell off while the hardware cursor — absolute — stays
      // put, which is the "input caret vs typed text off by one" drift. The
      // anchor keeps text at grid positions; worst case is one blank cell
      // after a disputed glyph, never a shifted run.
      let anchorNext = false;
      const base = y * this.w;
      for (let x = 0; x < this.w; x++) {
        const ch = this.chars[base + x];
        if (ch === undefined || ch === "") continue;
        // gap since last write -> two problems: (1) the cursor is NOT where
        // we need it, and (2) the skipped cells still hold STALE content from
        // earlier frames — the trailing \x1b[K only fires after the LAST cell
        // (e.g. the scrollbar thumb at W-2) and erases nothing. Clear the gap
        // now, while the cursor sits at the end of the previous content run.
        if (x !== physX || anchorNext) {
          // Clear the gap with DEFAULT colors, never the run's. `\x1b[K` is an
          // ERASE, and terminals implement background-color-erase: it paints the
          // cleared cells with the background that is currently active. Clearing
          // here while the selection highlight was the active run therefore
          // flooded every remaining cell on the line with the highlight — which
          // is why a multi-line selection lit each earlier row out to the right
          // edge, and why a line that WRAPS to the full width looked correct (no
          // gap, so no erase). Reset first, and track the reset so the next run
          // re-emits its own SGR. A wide-char re-anchor is NOT a gap: the cell
          // at x is fresh content, so it must not erase.
          if (x !== physX && painted < this.w) {
            if (runSgr) {
              if (this.lastHref) {
                line += "\x1b]8;;\x1b\\";
                this.lastHref = "";
              }
              line += "\x1b[0m";
              runSgr = "";
            }
            line += "\x1b[K";
          }
          line += `\x1b[${y + 1};${x + 1}H`;
          physX = x;
        }
        const stId = this.sty[base + x];
        const s = this.styles[stId] ?? {};
        // Strip C0/C1/DEL from the href: model output like
        // `[x](https://ok/\x07\x1b]52;c;…)` would otherwise terminate OSC 8
        // early and inject arbitrary OSC bytes (clipboard, title) into the
        // terminal stream.
        const href = (s.href ?? "").replace(/[\x00-\x1f\x7f-\x9f]/g, "");
        const sgr = this.sgrStr[stId] ?? sgrOf(s);
        if (sgr !== runSgr || href !== this.lastHref) {
          // sgrOf only ever ADDS attributes — a style that drops bg/bold/italic
          // emits nothing for it, and the terminal would keep the old attribute
          // for the rest of the run (this leaked the selection highlight to
          // end-of-line). Reset first, then apply. An href change also closes
          // the old OSC 8 link before the new one opens — two styles can share
          // an identical SGR string yet differ only in href.
          if (this.lastHref && href !== this.lastHref) line += "\x1b]8;;\x1b\\";
          line += runSgr ? `\x1b[0m${sgr}` : sgr;
          if (href) line += `\x1b]8;;${href}\x1b\\`;
          runSgr = sgr;
          this.lastHref = href;
        }
        line += ch;
        const cw = Math.max(1, charWidth(ch.codePointAt(0)!));
        physX += cw;
        painted += cw;
        lastEmitX = x;
        anchorNext = cw === 2;
      }
      out += line;
      // every dirty row leaves the terminal clean: close any open hyperlink,
      // then drop SGR state — the next dirty row re-emits whatever it needs.
      // lastHref resets to match the terminal, or the next row would assume a
      // link is still open and skip its opener.
      if (this.lastHref) {
        out += "\x1b]8;;\x1b\\";
        this.lastHref = "";
      }
      if (runSgr) out += "\x1b[0m";
      // Trailing erase fires ONLY when undefined cells exist AFTER the last
      // written cell — stale content to clean. `painted < w` was wrong: on a
      // sparse row (plain text + scrollbar cell at W-1, gap undefined between)
      // it fired AFTER the scrollbar cell and erased the track/thumb we had
      // just drawn. Tool-filled rows painted [0,W-1) fully, hit painted==w,
      // skipped the K — which is why the scrollbar showed over tool rows and
      // nowhere else.
      let staleTail = false;
      for (let x = lastEmitX + 1; x < this.w; x++) {
        if (this.chars[base + x] === undefined) {
          staleTail = true;
          break;
        }
      }
      if (staleTail) out += "\x1b[K";
    }
    if (dirty) {
      this.term.write(out);
      if (process.env.FOX_AGENT_TRACE) {
        try {
          require("node:fs").appendFileSync(
            process.env.FOX_AGENT_TRACE,
            out + "\x00FLUSH\x00",
          );
        } catch {}
      }
    }
    this._lastDirty = dirty;
    return dirty;
  }

  /** debug: dump the internal grid (chars + style ids) as one JSON line */
  dumpGrid(): string {
    const rows: string[] = [];
    for (let y = 0; y < this.h; y++) {
      let row = "";
      const base = y * this.w;
      for (let x = 0; x < this.w; x++) {
        const ch = this.chars[base + x];
        row += ch === undefined || ch === "" ? "\x01" : ch === " " ? "␣" : ch;
      }
      rows.push(row);
    }
    return rows.join("\n");
  }

  lastDirty() {
    return this._lastDirty;
  }

  forceRepaintAll() {
    this.prevHash.fill(NaN);
    this.markAllDirty();
  }
}

/**
 * Push-based compositor — extends the proven Screen grid/planes/flush with an
 * async-push scheduling surface for the transcript.
 *
 * The frame loop never calls panel code. The transcript's expensive derive runs
 * in an async task (scheduled on change) that stamps its plane when ready; the
 * frame loop only composite()+flush()es whatever the planes last held. A slow
 * derive therefore confines its cost to itself — every other region keeps
 * painting from its last-pushed state while it catches up.
 *
 * The geometry coordinator that used to live here (`Geometry`,
 * `pushGeometry`, `onSplitMoved`, `LAYOUT_FIELDS`) is gone: regions now
 * subscribe to state directly through src/tui/reactive.ts, so "who must repaint
 * when the split moves" is answered by what each paint function reads rather
 * than by a field list maintained by hand.
 */
export class PushCompositor extends Screen {
  constructor(term: Term) {
    super(term);
  }

  /**
   * Yield to the event loop so a slow region's derive doesn't starve the
   * spinner, the input bar, or a pending keystroke. The transcript derive
   * (ctrl+t expand, a long stream) can run for tens of ms; without a yield
   * here it sits inside one synchronous block with every region after it,
   * so the whole screen freezes until it finishes.
   */
  breathe(): Promise<void> {
    return new Promise<void>((r) => setTimeout(r, 0));
  }

  /**
   * Generic PUSH scheduler for a region's paint. Runs `paint()` in an async
   * task (after a macrotask yield) instead of synchronously inside the frame,
   * so a slow region — a plugin's write step, a heavy dock derive — never
   * blocks the frame loop or the other regions. `running`/`queued` coalesce a
   * burst of changes into one in-flight task plus one follow-up, so no update
   * is dropped but we never stack duplicate paints.
   */
  makeRegionPush(paint: () => void): () => void {
    let running = false;
    let queued = false;
    const run = async (): Promise<void> => {
      if (running) {
        queued = true;
        return;
      }
      running = true;
      try {
        do {
          queued = false;
          await this.breathe();
          paint();
        } while (queued);
      } finally {
        running = false;
      }
    };
    return () => {
      void run();
    };
  }

  /**
   * The transcript's PUSH: run `derive` (the expensive computeFrame re-wrap)
   * off the frame path, then hand the Frame to `stamp`. While this runs, the
   * frame loop is free — the spinner, dock and every other region paint from
   * their last-pushed state, so a slow derive never freezes them. Re-entrancy
   * is guarded by `deriveRunning`: a schedule that arrives mid-derive re-arms
   * for one more pass, so a burst of changes (ctrl+t over many nodes) still
   * lands every update instead of dropping the last one.
   *
   * A derive or stamp that THROWS is contained: `onError` reports it and the
   * loop continues to the next scheduled pass. Without the catch the rejection
   * escaped as an unhandled rejection and — worse — a deterministic throw
   * (a geometry bug, a bad row) rejected every later pass too, freezing the
   * region on its last good frame with no visible reason.
   */
  private deriveRunning = false;
  private deriveQueued = false;

  async pushFrame<T>(
    derive: () => T,
    stamp: (fr: T) => void,
    onLanded: () => void,
    onError?: (e: unknown) => void,
  ): Promise<void> {
    if (this.deriveRunning) {
      this.deriveQueued = true;
      return;
    }
    this.deriveRunning = true;
    try {
      do {
        this.deriveQueued = false;
        await this.breathe(); // let any pending frame/keystroke run first
        try {
          const fr = derive();
          stamp(fr);
          onLanded();
        } catch (e) {
          onError?.(e);
        }
      } while (this.deriveQueued);
    } finally {
      this.deriveRunning = false;
    }
  }
}

/**
 * One compositing layer: a full-screen cell buffer an owner region stamps
 * complete content into every frame it changes. Shares the screen's style
 * table so style ids move between planes and the grid without translation.
 *
 * A plane cell is `undefined` until written — unwritten cells are TRANSPARENT
 * in composite, letting lower planes (ultimately the transcript) show
 * through. Opaqueness is per-cell, not per-region: a hint bar fillRows its
 * band, a queue box fills its panel, a bare overlay line covers only the
 * cells its glyphs occupy.
 */
export class Plane {
  chars: (string | undefined)[];
  sty: Uint16Array;
  /**
   * Rows written since the last clear — the per-plane damage map.
   *
   * `clearRows(0, H)` is how every region restamps, and the old version walked
   * all W cells of all H rows to discover that 39 of 40 rows were already
   * empty. A written row is the only row a clear can do anything for, so the
   * clear becomes proportional to the content, not the plane area.
   */
  private touched: Uint8Array;
  /**
   * Write clip rect [x0,y0,x1,y1) — writes outside are dropped. Defaults to
   * the full screen (built-in regions own their layout); plugin regions get
   * the rect they registered so a plane can never paint outside its region,
   * however buggy its painter. The BUFFER stays full-screen either way:
   * regions paint disjoint moving bands, so per-plane sizing would realloc
   * every frame — containment is a clamp on writes, not a buffer shape.
   */
  clip: [number, number, number, number] | null = null;

  constructor(
    public readonly name: string,
    public z: number,
    private scr: Screen,
  ) {
    this.chars = new Array(scr.w * scr.h).fill(undefined);
    this.sty = new Uint16Array(scr.w * scr.h).fill(scr.defaultStyle());
    this.touched = new Uint8Array(scr.h);
  }

  private cx0(): number {
    return this.clip ? Math.max(0, this.clip[0]) : 0;
  }
  private cx1(): number {
    return this.clip ? Math.min(this.scr.w, this.clip[2]) : this.scr.w;
  }
  private cy0(): number {
    return this.clip ? Math.max(0, this.clip[1]) : 0;
  }
  private cy1(): number {
    return this.clip ? Math.min(this.scr.h, this.clip[3]) : this.scr.h;
  }

  /** screen dimensions changed — buffer sizes follow, CONTENT is preserved */
  realloc(oldW: number, oldH: number): void {
    // Copy the old cells into the new buffer instead of blanking it. The
    // transcript region repaints through an ASYNC derive (screen.pushFrame
    // awaits a macrotask before computing), so on the resize frame this plane
    // is the only thing there is to paint — and blanking it made the whole
    // transcript flash black for as long as that derive took (hundreds of ms
    // on a long session: the "black, then normal after a few seconds" report).
    // Content at the old width is stale-wrapped, but stale beats blank: the
    // next derive overwrites it, and the alternative is showing nothing.
    const oldChars = this.chars;
    const oldSty = this.sty;
    const oldTouched = this.touched;
    const w = this.scr.w;
    const h = this.scr.h;
    this.chars = new Array(w * h).fill(undefined);
    this.sty = new Uint16Array(w * h).fill(this.scr.defaultStyle());
    const copyH = Math.min(h, oldH);
    const copyW = Math.min(w, oldW);
    for (let y = 0; y < copyH; y++) {
      const from = y * oldW;
      const to = y * w;
      for (let x = 0; x < copyW; x++) {
        this.chars[to + x] = oldChars[from + x];
        this.sty[to + x] = oldSty[from + x];
      }
    }
    // Mark only the rows that actually held content. Marking every preserved
    // row would make the next clearRows/composite redo the whole frame and
    // throw away the damage tracking that keeps a redraw cheap.
    this.touched = new Uint8Array(h).fill(0);
    for (let y = 0; y < copyH; y++) if (oldTouched[y]) this.touched[y] = 1;
  }

  clear(): void {
    const w = this.scr.w;
    const def = this.scr.defaultStyle();
    for (let y = 0; y < this.scr.h; y++) {
      if (!this.touched[y]) continue;
      this.touched[y] = 0;
      const base = y * w;
      this.chars.fill(undefined, base, base + w);
      this.sty.fill(def, base, base + w);
      // Only a row that actually held content needs the grid to recomposite.
      this.scr.markRowDirty(y);
    }
    this.touched.fill(0);
  }

  clearRows(y0: number, y1: number): void {
    const lo = Math.max(this.cy0(), y0);
    const hi = Math.min(this.cy1(), y1);
    const w = this.scr.w;
    const def = this.scr.defaultStyle();
    for (let y = lo; y < hi; y++) {
      // Nothing written since the last clear: the row is already blank, and
      // the grid already shows it blank. Skipping is both cheaper and keeps
      // the dirty set from going full-frame on every region push.
      if (!this.touched[y]) continue;
      this.touched[y] = 0;
      const base = y * w;
      this.chars.fill(undefined, base, base + w);
      this.sty.fill(def, base, base + w);
      // A touched row held content, so losing it is a visible change.
      this.scr.markRowDirty(y);
    }
    // Rows OUTSIDE the clip still have to reach the grid when the region WROTE
    // there last frame: the clip only bounds writes, and a plane keeps a
    // full-screen buffer. Those rows are marked by their own writes having set
    // the touched bit and the grid damage at write time, and by dropPlane()'s
    // full invalidation when the region goes away.
  }

  text(x: number, y: number, str: string, st: number): number {
    const w = this.scr.w;
    if (y < this.cy0() || y >= this.cy1()) return x;
    const want = this.scr.styles[st] ?? {};
    let cx = x;
    let wrote = false;
    const xLimit = this.cx1();
    const xStart = this.cx0();
    // Per-call memo for the background-inherit path — the same two-slot fix
    // Screen.text carries (see the note there). Without it this called sgr()
    // for EVERY cell of text painted over a filled row: measured 2588 ms for
    // 500 frames of 40 filled+written rows vs a fraction of that with the memo.
    // Two slots because a run can cross from a filled row onto an unfilled one
    // and back, which would thrash a single slot on exactly that boundary.
    let m1bg: string | undefined;
    let m1st = -1;
    let m2bg: string | undefined;
    let m2st = -1;
    let lastCell = -1;
    for (const ch of str) {
      const cw = charWidth(ch.codePointAt(0)!);
      if (cw === 0) {
        if (lastCell >= 0) {
          this.chars[lastCell] += ch;
          wrote = true;
        }
        continue;
      }
      if (cx >= xLimit) break;
      // cursor still advances left of the clip (the caller tracks position),
      // but no cell is written outside the region
      const i = y * w + cx;
      // same bg-inherit rule as the grid: text over a filled area keeps the
      // fill's background — compositing belongs in the buffer, not in
      // terminal SGR state that leaks sideways
      let finalSt = st;
      if (!want.bg) {
        const curBg = (this.scr.styles[this.sty[i]] ?? {}).bg;
        if (curBg) {
          if (curBg === m1bg) finalSt = m1st;
          else if (curBg === m2bg) finalSt = m2st;
          else {
            finalSt = this.scr.sgr({ ...want, bg: curBg });
            m2bg = m1bg;
            m2st = m1st;
            m1bg = curBg;
            m1st = finalSt;
          }
        }
      }
      if (cx >= xStart) {
        this.chars[i] = ch;
        this.sty[i] = finalSt;
        lastCell = i;
        wrote = true;
      }
      if (cw === 2 && cx + 1 < w) {
        if (cx + 1 >= xStart) {
          this.chars[i + 1] = "";
          this.sty[i + 1] = finalSt;
          wrote = true;
        }
        cx += 2;
      } else {
        cx += cw;
      }
    }
    if (wrote) this.touch(y);
    return cx;
  }

  fillRow(y: number, x0: number, x1: number, st: number): void {
    if (y < this.cy0() || y >= this.cy1()) return;
    const w = this.scr.w;
    const lo = Math.max(this.cx0(), x0);
    const hi = Math.min(this.cx1(), x1);
    if (hi <= lo) return;
    for (let x = lo; x < hi; x++) {
      const i = y * w + x;
      this.chars[i] = " ";
      this.sty[i] = st;
    }
    this.touch(y);
  }

  restyle(y: number, x0: number, x1: number, bg: string): void {
    if (y < this.cy0() || y >= this.cy1()) return;
    const w = this.scr.w;
    const lo = Math.max(this.cx0(), x0);
    const hi = Math.min(this.cx1(), x1);
    if (hi <= lo) return;
    for (let x = lo; x < hi; x++) {
      const i = y * w + x;
      if (this.chars[i] === undefined) this.chars[i] = " ";
      this.sty[i] = this.scr.restyleId(this.sty[i], bg);
    }
    // Selection highlight is a WRITE and has to reach the grid like one. This
    // was masked while clearRows() marked every row dirty unconditionally;
    // without it a selection painted onto a row that was empty last frame would
    // sit in the plane and never composite.
    this.touch(y);
  }

  /** Record a write: the row is now non-blank and must reach the grid. */
  private touch(y: number): void {
    this.touched[y] = 1;
    this.scr.markRowDirty(y);
  }

  /** first/last row containing any defined cell — hit tests and debug */
  extent(): { y0: number; y1: number } | null {
    const w = this.scr.w;
    let y0 = -1;
    let y1 = -1;
    for (let y = 0; y < this.scr.h; y++) {
      const base = y * w;
      for (let x = 0; x < w; x++) {
        if (this.chars[base + x] !== undefined) {
          if (y0 < 0) y0 = y;
          y1 = y + 1;
          break;
        }
      }
    }
    return y0 < 0 ? null : { y0, y1 };
  }
}

function sgrOf(s: Style): string {
  let out = "";
  if (s.fg && s.fg.startsWith("#")) {
    const v = rgb(s.fg);
    out += `\x1b[38;2;${(v >> 16) & 255};${(v >> 8) & 255};${v & 255}m`;
  } else if (s.fg) {
    out += ansiColor(s.fg, false);
  }
  if (s.bg && s.bg.startsWith("#")) {
    const v = rgb(s.bg);
    out += `\x1b[48;2;${(v >> 16) & 255};${(v >> 8) & 255};${v & 255}m`;
  } else if (s.bg) {
    out += ansiColor(s.bg, true);
  }
  if (s.bold) out += "\x1b[1m";
  if (s.faint) out += "\x1b[2m"; // faint/dim intensity
  if (s.italic) out += "\x1b[3m";
  if (s.strike) out += "\x1b[9m";
  return out;
}

const NAMED: Record<string, number> = {
  black: 0,
  red: 1,
  green: 2,
  yellow: 3,
  blue: 4,
  magenta: 5,
  cyan: 6,
  white: 7,
};
function ansiColor(name: string, bg: boolean): string {
  const base = NAMED[name];
  if (base !== undefined) return `\x1b[${bg ? 4 : 3}${base}m`;
  return `\x1b[${bg ? 48 : 38};5;${parseInt(name, 10) || 0}m`;
}
