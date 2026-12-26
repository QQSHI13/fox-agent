/**
 * Item → transcript rows: the render path, its caches, and the stream/think
 * kernels.
 *
 * Split out of app.ts: the row builders are pure over an `Item` plus a width,
 * and the only app state they touch is the item list (for cache pruning), the
 * streaming seq (for the predicted [N] chip), the per-item revision map and the
 * two style ids baked into rows. Those arrive through `ItemRowsDeps`, the same
 * shape `createInputModule` uses.
 */
import type { Row } from "./layout.ts";
import { itemEdgeSpan, contentWidth } from "./layout.ts";
import type { Item, ItemKind } from "../view/model.ts";
import type { Seg } from "./wrap.ts";
import { wrapSegs, wrapText } from "./wrap.ts";
import { renderMarkdown, wrapCodeAware } from "./markdown.ts";
import { createPlainRows, createStreamRows, isStreamRewind } from "./rows.ts";
import {
  ansiSegs,
  diffSegs,
  highlightVersion,
  jsonSegs,
  pathSegs,
  statusSegs,
  wordDiff,
} from "./highlight.ts";
import { liveTheme, type Theme } from "./themes.ts";

/** Live palette: resolves against the active theme on every access. */
const C = liveTheme<keyof Theme>();

/** Everything the row renderers need from the app closure. */
export interface ItemRowsDeps {
  /** Live overlay items (cache pruning and think-kernel GC key off these). */
  items(): Item[];
  /** Predicted seq for the streaming tail's [N] chip, or -1. */
  streamSeq(): number;
  /** Per-item revision map: a bump invalidates that item's cached rows. */
  revs: Map<number, number>;
  /** Style ids baked into rows at build time (theme-dependent). */
  styles(): { barBgRow: number; toolBgRow: number };
  /** Keys that must never be evicted from the row cache (the chrome header). */
  chromeKeys(): readonly number[];
  /** Tell the transcript source a cached item was forgotten. */
  forgetItem(k: number): void;
  /** True when a tool head's input already fits the head line. */
  toolInputFits(it: Item): boolean;
  /** Materialize a tool head's deferred detail (lazy pretty-print). */
  fillDetail(it: Item): void;
}

/** Width of the `[N]` chip label for a seq. */
export const MARKER_W = (seq: number) => `[${seq}]`.length;

/**
 * The seq whose CHIP this item paints, or undefined if it paints none.
 *
 * A tool body carries the head's seq (they are one message) but sets
 * `markerCont`, so it never draws a chip and must reserve NO gutter. Keying
 * geometry off `it.seq` treated the body as marked: its wrap reserved a
 * gutter it does not have and its selection landed a chip-width right of the
 * text. One predicate, so paint, wrap and hit-test agree.
 */
export const rowSeq = (it: Item): number | undefined =>
  it.seq !== undefined && !it.markerCont ? it.seq : undefined;

export function createItemRows(deps: ItemRowsDeps) {
  // span is the item's non-blank edge span, computed once at fill — countRows
  // asks for it for EVERY item on EVERY frame (twice with the scrollbar), and
  // rescanning the row arrays there was the O(nodes) render cost on long sessions
  // per (item, width): computeFrame counts at W and counts AGAIN at W-2 when
  // the scrollbar shows, so one width per item thrashed the cache — every
  // frame re-rendered ALL items at W (evicting W-2), then all at W-2
  // (evicting W): 60ms+ of pure re-render per scroll tick on a long session.
  // Nested by width keeps both warm; the prune sweep walks the outer (item)
  // keys and stays correct, and the clear()s are whole-map as before.
  const lineCache = new Map<
    number,
    Map<
      number,
      {
        rev: number;
        rows: Row[];
        hl: number;
        span: [number, number];
        visible: Row[];
      }
    >
  >();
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

  function withMarker(rows: Row[], seq: number, continuation = false): Row[] {
    // the chip label is EXACTLY `[N]` — the background spans the brackets and
    // digits, never a trailing space. The gap after it is uncolored (added by
    // the paint loop), so no stray bg cell follows the marker.
    const label = `[${seq}]`;
    const chip = {
      label,
      bg: C.markerBg ?? C.accent,
      fg: C.barBg,
      w: label.length,
    };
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
  function buildItemRows(
    it: Item,
    w: number,
  ): { rows: Row[]; span: [number, number]; visible: Row[] } {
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
      if (firstLine && mlines.length && /^[┌├│└]/.test(mlines[0][0]?.t ?? ""))
        mlines = renderMarkdown(it.text, undefined, firstW);
      for (const mline of mlines)
        rows.push(
          ...wrapCodeAware(mline, w, firstOpts()).map((segs) => ({ segs })),
        );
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
      const boxFill = (segs: Seg[]): { segs: Seg[]; bg: number } => ({
        segs,
        bg: deps.styles().barBgRow,
      });
      rows = [
        boxFill([{ t: `╭${"─".repeat(inner)}╮`, fg: C.info, bg: C.barBg }]),
      ];
      for (const src of it.text.split("\n")) {
        // an empty source line still gets a row, so a multi-paragraph message
        // keeps its shape instead of collapsing into one run
        for (const part of src.trim() ? wrapText(src, textW) : [""]) {
          const pad = " ".repeat(Math.max(0, textW - Bun.stringWidth(part)));
          rows.push(
            boxFill([{ t: `│ ${part}${pad} │`, fg: C.info, bg: C.barBg }]),
          );
        }
      }
      rows.push(
        boxFill([{ t: `╰${"─".repeat(inner)}╯`, fg: C.info, bg: C.barBg }]),
      );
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
        const words =
          e && e.fed === it.text.length
            ? e.words
            : it.text.trim()
              ? it.text.trim().split(/\s+/).length
              : 0;
        rows = [{ segs: [{ t: `▸ thinking (${words} words)`, fg: C.think }] }];
      }
    } else if (
      it.kind === "toolhead" &&
      (it.detail || it.argsRaw !== undefined)
    ) {
      // a tool call whose input overflowed the head line: collapsed shows the
      // one-liner with a leading arrow (like thinking/output) plus a hint, so
      // the affordance is visible without reading to the end of the line;
      // expanded wraps the FULL input across the whole screen width instead of
      // stopping at 60 chars
      if (it.expanded) {
        deps.fillDetail(it);
        rows = wrapSegs(
          [{ t: `▾ ${it.text}`, fg: C.tool }],
          w,
          undefined,
          firstOpts(),
        ).map((segs) => ({ segs }));
        rows.push(
          ...wrapSegs([{ t: `  ${it.detail ?? ""}`, fg: C.chrome }], w).map(
            (segs) => ({ segs }),
          ),
        );
      } else {
        rows = [
          {
            segs: [
              { t: "▸ ", fg: C.chrome },
              { t: it.text, fg: C.tool },
              // a one-line input that already fits collapses to the same
              // pixels expanded — folding it would be a no-op surprise
              ...(deps.toolInputFits(it) ? [] : [{ t: " · input", fg: C.chrome }]),
            ],
          },
        ];
      }
    } else if (it.kind === "toolbody") {
      if (!it.toolResult) {
        // info lines that borrow the muted style (welcome, hints) — no arrow, no ↳
        rows = wrapSegs([{ t: it.text, ...itemStyle(it.kind) }], w).map(
          (segs) => ({ segs }),
        );
      } else if (it.expanded) {
        // full output: real lines, no ⏎ one-lining, no ↳ prefix. Rich mode
        // paints unified-diff/git markers in their own colors.
        rows = [];
        if (it.mdBody) {
          // markdown body (todo task lists): through the md parser so
          // task-list syntax renders as status marks, not punctuation
          for (const mline of renderMarkdown(it.text, undefined, w))
            rows.push(...wrapCodeAware(mline, w).map((segs) => ({ segs })));
        } else {
          const lines = it.text.split("\n");
          // Pair each -/+ run so rich mode can word-diff INSIDE changed lines:
          // pairOf[i] is the index of the line this one is paired with.
          const pairOf = new Map<number, number>();
          for (let li = 0; li + 1 < lines.length; li++) {
            if (
              /^-/.test(lines[li]) &&
              /^\+/.test(lines[li + 1]) &&
              !/^---/.test(lines[li]) &&
              !/^\+\+\+/.test(lines[li + 1])
            ) {
              pairOf.set(li, li + 1);
              pairOf.set(li + 1, li);
              li++;
            }
          }
          for (let li = 0; li < lines.length; li++) {
            let colored: Seg[] | null;
            {
              const line = lines[li];
              const paired = pairOf.has(li)
                ? wordDiffSegs(line, lines[pairOf.get(li)!])
                : null;
              // word-diff (partial change) beats whole-line diff coloring;
              // then ANSI passthrough, then the structural tints
              colored = paired ?? ansiSegs(line);
              const plain =
                colored.length === 1 &&
                !colored[0].fg &&
                !colored[0].bold &&
                !colored[0].italic &&
                !colored[0].strike;
              if (plain) {
                colored =
                  diffSegs(line) ??
                  statusSegs(line) ??
                  pathSegs(line) ??
                  (looksLikeJson(line) ? jsonSegs(line) : null);
              }
            }
            const segs = colored
              ? [{ t: "  ", fg: C.chrome }, ...colored]
              : [{ t: `  ${lines[li]}`, ...itemStyle(it.kind) }];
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
              {
                t: `  ▸ output (${lines > 1 ? `${lines} lines` : `${chars} chars`})`,
                fg: C.chrome,
              },
              // Say when the model read an EXCERPT of this row: otherwise a reply
              // that ignored the middle of a long output looks like a model
              // failure rather than the display budget it actually was.
              ...(it.truncated
                ? [{ t: " · model saw an excerpt", fg: C.chrome }]
                : []),
            ],
          },
        ];
      }
    } else {
      rows = wrapSegs(
        [{ t: it.text, ...itemStyle(it.kind) }],
        w,
        undefined,
        firstOpts(),
      ).map((segs) => ({ segs }));
    }
    if (rowSeq(it) !== undefined)
      rows = withMarker(rows, rowSeq(it)!, it.markerCont);
    // Bake the tool-block background into the cached rows ONCE, at build time.
    // frameInput().renderItem used to clone EVERY visible row on EVERY frame
    // just to stamp this; the rows are read-only once handed to layout, so the
    // cache can carry the background and renderItem returns a plain slice.
    // lineCache is cleared by initStyles' callers on every theme and resize
    // (rethemeIfNeeded / doResize), so a stale style id cannot survive a switch.
    if (it.kind === "toolhead" || it.toolResult) {
      for (const r of rows) r.bg = deps.styles().toolBgRow;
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
  function itemRows(
    it: Item,
    w: number,
  ): { rows: Row[]; span: [number, number]; visible: Row[] } {
    const perWidth = lineCache.get(it.k);
    const cached = perWidth?.get(w);
    const rev = deps.revs.get(it.k) ?? 0;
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
    const exempt = new Set<number>(deps.chromeKeys());
    for (const it of deps.items()) exempt.add(it.k);
    for (const k of lineCache.keys()) {
      if (lineCache.size <= LINE_CACHE_MAX_ITEMS) break;
      if (exempt.has(k)) continue;
      lineCache.delete(k);
      deps.forgetItem(k);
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
  const thinkKernels = new Map<
    number,
    {
      w: number;
      fed: number;
      k: import("./rows.ts").PlainRows;
      words: number;
      endsSpace: boolean;
    }
  >();

  function thinkRows(it: Item, w: number): Row[] {
    let e = thinkKernels.get(it.k);
    if (!e || e.w !== w || e.fed > it.text.length) {
      e = {
        w,
        fed: 0,
        k: createPlainRows(w, { fg: C.think }),
        words: 0,
        endsSpace: true,
      };
      thinkKernels.set(it.k, e);
      if (thinkKernels.size > 8) {
        // items are re-minted on refresh(); drop kernels nothing points at
        const live = new Set(deps.items().map((i) => i.k));
        for (const key of thinkKernels.keys())
          if (!live.has(key)) thinkKernels.delete(key);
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
    const seq = deps.streamSeq();
    if (seq <= 0) return rows;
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
    if (
      entry.marked &&
      entry.markedSeq === seq &&
      entry.markedChars === entry.len
    )
      return entry.marked;
    const marked = withMarker(rows, seq);
    entry.marked = marked;
    entry.markedSeq = seq;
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
    const streamSeq = deps.streamSeq();
    const firstW = contentWidth(w, streamSeq > 0 ? streamSeq : undefined);
    let entry = streamKernels.get(firstW);
    // A SHRINK or a divergence inside the fed prefix means a rewind — a new
    // message reusing this width's kernel after the old one settled (see
    // isStreamRewind). The kernel's accumulated state is invalid then; start
    // fresh. `entry.text` is the text AS FED, the only correct comparison.
    if (!entry || isStreamRewind(entry.text, text)) {
      entry = {
        len: 0,
        text: "",
        k: createStreamRows(w, { firstReserve: w - firstW }),
      };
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
  return {
    buildItemRows,
    itemRows,
    countItemTransient,
    streamRows,
    countStreamRows,
    lineCache,
    streamKernels,
    thinkKernels,
  };
}
