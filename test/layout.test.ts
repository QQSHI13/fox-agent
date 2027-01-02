import { describe, expect, test } from "bun:test";
import {
  chipGutter,
  contentOrigin,
  contentOriginForChip,
  contentWidth,
  scrollPositionLabel,
} from "../src/tui/layout.ts";

// The [N] marker's gutter used to be re-derived in five places (the wrap width
// in itemRows, the wrap width in streamRows, the paint loop's content offset,
// the selection restyle, and the click-to-column mapping). Each drifted from the
// others, which is how reserving the chip but not its gap column overflowed a
// row by one and made a selected marked row look displaced, and how a flat
// `x - 1` click mapping put the selection chipWidth columns off. These tests
// pin the three views to ONE definition, so a future edit cannot move one
// without the others.
describe("marker gutter: one geometry, three consumers", () => {
  test("content width and content origin account for the chip AND its gap column", () => {
    const W = 80;
    for (const seq of [1, 9, 10, 100, 1000]) {
      const gutter = chipGutter(seq);
      // the gutter is the chip plus one uncolored column
      expect(gutter).toBe(`[${seq}]`.length + 1);
      // content starts after the gutter; the chip row's wrap budget is the rest
      // PLUS one, because wrapSegs already spends a column on its ragged edge
      // (a row starting at column 1 gets `W`, not `W - 1`)
      expect(contentOrigin(seq)).toBe(gutter);
      expect(contentWidth(W, seq)).toBe(W - gutter + 1);
      // the invariant that was violated: the last painted column stays inside
      expect(contentOrigin(seq) + contentWidth(W, seq) - 1).toBeLessThanOrEqual(
        W,
      );
    }
  });

  test("a marked item's continuation rows use the FULL width (chip only borrows line 1)", () => {
    // Every wrapped line after the first starts at the plain left margin, so it
    // must wrap at `W`, not `W - gutter`. Wrapping the whole item at the chip
    // row's budget left each continuation line short by the marker's width —
    // the reported "text wraps too early" bug.
    const W = 80;
    const seq = 12;
    const firstW = contentWidth(W, seq);
    const lines = wrapSegs([{ t: "word ".repeat(200).trim() }], W, undefined, {
      firstReserve: W - firstW,
    });
    const lineWidth = (segs: { t: string }[]) =>
      segs.reduce((n, s) => n + s.t.length, 0);
    const widths = lines.map(lineWidth);
    // the chip row lives inside its narrow budget...
    expect(widths[0]).toBeLessThanOrEqual(firstW);
    // ...while continuation rows are as wide as an unmarked wrap gets (a run of
    // spaces may land exactly on the wrap column)
    expect(Math.max(...widths.slice(1))).toBeGreaterThanOrEqual(W - 1);
    expect(Math.max(...widths.slice(1))).toBeLessThanOrEqual(W);
    expect(lines.length).toBeGreaterThan(2);
  });

  test("an unmarked row is untouched — no gutter, full width", () => {
    expect(chipGutter(undefined)).toBe(0);
    expect(contentOrigin(undefined)).toBe(1);
    expect(contentWidth(80, undefined)).toBe(80);
    expect(contentOrigin(undefined) + contentWidth(80, undefined)).toBe(81);
  });

  test("the two contentOrigin spellings agree (seq-based and chip-width-based)", () => {
    // paint() holds the marker's chip WIDTH, hit-tests hold the seq. They must
    // resolve to the same column, or clicking and painting disagree.
    for (const seq of [1, 9, 10, 100, 1000]) {
      const chipW = `[${seq}]`.length;
      expect(contentOriginForChip(chipW)).toBe(contentOrigin(seq));
    }
    // an unmarked row has no chip and starts at the margin
    expect(contentOriginForChip(0)).toBe(contentOrigin(undefined));
  });

  test("a very narrow terminal still leaves a usable wrap column", () => {
    // the floor: no negative or zero width, however big the chip
    expect(contentWidth(4, 1000)).toBeGreaterThanOrEqual(8);
    expect(contentWidth(0, 1)).toBeGreaterThanOrEqual(8);
  }); // A tool BODY carries its head's seq (they are one message) but paints no
  // chip, so it must reserve no gutter. The app decides this with a rowSeq()
  // predicate rather than reading seq directly — these tests pin the geometry
  // the predicate implies, so 'the line after the marker is also clickable' and
  // 'selection on the second line of a tool call is displaced' cannot return.
  test("a marker continuation reserves NO gutter (a tool body paints no chip)", () => {
    const W = 80;
    const HEAD_SEQ = 12;
    // the head: chip, so gutter applies to its first row
    expect(contentWidth(W, HEAD_SEQ)).toBe(W - chipGutter(HEAD_SEQ) + 1);
    // the body: same message, no chip — identical to an unmarked row
    expect(contentWidth(W, undefined)).toBe(W);
    expect(contentOrigin(undefined)).toBe(1);
    // and therefore the body's selection starts at the plain margin, not
    // chipWidth columns in — the displacement this fixes
    expect(contentOrigin(undefined)).toBeLessThan(contentOrigin(HEAD_SEQ));
  });
});
import {
  computeFrame,
  itemEdgeSpan,
  scrollbarGeom,
  scrollbarScrollTop,
  viewportHeight,
  type FrameInput,
  type Row,
} from "../src/tui/layout.ts";
import { renderMarkdown } from "../src/tui/markdown.ts";
import { wrapSegs } from "../src/tui/wrap.ts";

const base: FrameInput = {
  W: 100,
  H: 30,
  scrollTop: 0,
  stick: true,
  scrollbar: true,
  items: [],
  streamText: null,
  renderItem: (it: any, w: number) => [
    { segs: [{ t: `x`.repeat(Math.min(20, w)) }] },
  ],
  countItem: (_it: any, _w: number) => 1,
  renderStream: (text: string, w: number) =>
    text.split("\n").map((l: string) => ({ segs: [{ t: l.slice(0, w) }] })),
  countStream: (text: string) => text.split("\n").length,
  inputRows: 1,
  caretRow: 0,
  INPUT_MAX_ROWS: 8,
  pendingCount: 0,
};

describe("computeFrame", () => {
  test("content fits: no scrollbar, full width", () => {
    const fr = computeFrame({
      ...base,
      items: [1, 2, 3].map((k) => ({ kind: "md", k })),
    });
    expect(fr.sbShowing).toBe(false);
    expect(fr.contentWidth).toBe(100);
    // 3 content rows + one blank between each pair; blanks own -1 so the
    // owner array stays aligned to rows (hit-test rows never desync)
    expect(fr.total).toBe(5);
    expect(fr.owner.length).toBe(fr.rows.length);
    expect(fr.owner).toEqual([1, -1, 2, -1, 3]);
  });

  test("overflow: rebuilds at W-2 and shows the scrollbar", () => {
    const items = Array.from({ length: 100 }, (_, k) => ({ kind: "md", k }));
    const fr = computeFrame({ ...base, items });
    expect(fr.sbShowing).toBe(true);
    expect(fr.contentWidth).toBe(98);
    expect(fr.total).toBe(100 + 99); // one blank between each pair
    expect(fr.stick).toBe(true);
    expect(fr.scrollTop).toBe(199 - fr.vh);
    // window: only ~3 viewports of rows built, not 199
    expect(fr.rowCount).toBeLessThan(199);
  });

  test("disabled scrollbar never reserves a column", () => {
    const items = Array.from({ length: 100 }, (_, k) => ({ kind: "md", k }));
    const fr = computeFrame({ ...base, items, scrollbar: false });
    expect(fr.sbShowing).toBe(false);
    expect(fr.contentWidth).toBe(100);
  });

  test("spacing: blank between items, toolhead->toolbody glued", () => {
    const items = [
      { kind: "md", k: 1 },
      { kind: "toolhead", k: 2, toolResult: false },
      { kind: "toolbody", k: 3, toolResult: true },
      { kind: "md", k: 4 },
    ];
    const fr = computeFrame({ ...base, items });
    // rows: md / blank / head / body / blank / md — head->body glued (no blank)
    // rows: md / blank / head / body / blank / md — head->body glued (no blank)
    expect(fr.total).toBe(6);
    expect(fr.owner).toEqual([1, -1, 2, 3, -1, 4]);
  });

  test("queue rows shrink the viewport and lift the dock", () => {
    const a = viewportHeight({
      H: 30,
      inputRows: 1,
      INPUT_MAX_ROWS: 8,
      pendingCount: 0,
    });
    const b = viewportHeight({
      H: 30,
      inputRows: 1,
      INPUT_MAX_ROWS: 8,
      pendingCount: 3,
    });
    expect(b).toBe(a - 3);
    const fr = computeFrame({ ...base, pendingCount: 3 });
    expect(fr.queueH).toBe(3);
  });

  test("at-bottom implies stick regardless of input stick", () => {
    const items = Array.from({ length: 100 }, (_, k) => ({ kind: "md", k }));
    const fr = computeFrame({ ...base, items, stick: false, scrollTop: 99999 });
    expect(fr.stick).toBe(true);
    // scrolled up: stick passes through
    const fr2 = computeFrame({ ...base, items, stick: false, scrollTop: 5 });
    expect(fr2.stick).toBe(false);
    expect(fr2.scrollTop).toBe(5);
  });

  test("count and render agree: total is the rows actually painted, and the end is reachable", () => {
    // md items whose text ends in a newline render a trailing blank row —
    // exactly the shape that used to be counted stripped and painted whole,
    // which shorted `total` by a row per message and left the tail unreachable
    const mdRows = (text: string, w: number): Row[] =>
      renderMarkdown(text).flatMap((m) =>
        wrapSegs(m, w).map((segs) => ({ segs })),
      );
    const both = (it: any, w: number) => {
      const rows = mdRows(it.text, w);
      const [a, b] = itemEdgeSpan(rows);
      return rows.slice(a, b);
    };
    const items = Array.from({ length: 100 }, (_, k) => ({
      kind: "md",
      k,
      text: `message ${k}\n`,
    }));
    // what paint would lay down if every item were built whole: bodies + one
    // blank between each pair
    const trueRows =
      items.reduce((a, it) => a + both(it, 78).length, 0) + (items.length - 1);

    const fr = computeFrame({
      ...base,
      W: 80,
      H: 30,
      items,
      renderItem: both,
      countItem: (it: any, w: number) => both(it, w).length,
    });

    expect(fr.total).toBe(trueRows);
    expect(fr.total).toBeGreaterThan(fr.vh); // a real scroll range, not a trivial case
    // at the bottom the last content row must be reachable — this is the line
    // the old mismatch broke, by exactly one row per newline-terminated message
    expect(fr.scrollTop).toBe(trueRows - fr.vh);
    // and the window built for that offset still fills the viewport
    expect(fr.rowCount - fr.winOffset).toBe(fr.vh);
  });

  test("cache-hit frames reuse the renderItem row objects (no per-frame row cloning)", () => {
    // The app's frameInput().renderItem used to clone every visible row on
    // every frame just to stamp the tool-block background. The background is
    // now baked into the cached rows and renderItem hands back a cached slice,
    // so layout must pass those row objects straight through. If layout ever
    // clones, a cache-hit frame would allocate a whole window of Row objects
    // again and this identity check would fail.
    const items = Array.from({ length: 60 }, (_, k) => ({ kind: "md", k }));
    const cache = new Map<number, Row[]>();
    const rowsOf = (k: number): Row[] => {
      let rows = cache.get(k);
      if (!rows) {
        rows = Array.from({ length: 5 }, (_, r) => ({
          segs: [{ t: `item ${k} row ${r}` }],
          bg: 196,
        }));
        cache.set(k, rows);
      }
      return rows;
    };
    const inp: FrameInput = {
      ...base,
      W: 80,
      H: 30,
      items,
      scrollTop: 100,
      stick: false,
      renderItem: (it: any) => {
        const rows = rowsOf(it.k);
        const [a, b] = itemEdgeSpan(rows);
        return rows.slice(a, b);
      },
      countItem: (it: any) => {
        const [a, b] = itemEdgeSpan(rowsOf(it.k));
        return b - a;
      },
    };
    const first = computeFrame(inp);
    const second = computeFrame(inp);
    expect(second.rows.length).toBe(first.rows.length);
    expect(second.owner).toEqual(first.owner);
    // separator blanks are built fresh by layout (owner -1); item rows must be
    // the exact cached objects, not copies
    for (let i = 0; i < first.rows.length; i++) {
      if (first.owner[i] !== -1) expect(second.rows[i]).toBe(first.rows[i]);
    }
  });

  test("an item ending at the window start is not rendered", () => {
    // Window arithmetic used to treat bodyEnd == from as an intersection and
    // call renderItem for a wholly-above-window item, only to slice away every
    // row it returned. The separator blank at the window's first row belongs to
    // the NEXT item; the finished item must not pay for a render.
    const items = Array.from({ length: 10 }, (_, k) => ({ kind: "md", k }));
    const body = Array.from({ length: 10 }, () => ({ segs: [{ t: "x" }] }));
    const rendered: number[] = [];
    const fr = computeFrame({
      ...base,
      items,
      scrollTop: 38, // with base's vh=28, the window starts at absolute row 10
      stick: false,
      renderItem: (it: any) => {
        rendered.push(it.k);
        return body;
      },
      countItem: () => 10,
    });

    expect(fr.scrollTop).toBe(38);
    expect(rendered).not.toContain(0);
    expect(rendered).toContain(1);
  });

  test("itemEdgeSpan trims an item's own edge blanks, keeps interior ones", () => {
    const row = (t: string): Row => ({ segs: t === "" ? [] : [{ t }] });
    expect(itemEdgeSpan([row("a"), row(""), row("b")])).toEqual([0, 3]); // interior blank stays
    expect(itemEdgeSpan([row(""), row("a"), row("")])).toEqual([1, 2]); // both edges go
    expect(itemEdgeSpan([row(""), row("")])).toEqual([2, 2]); // all-blank: nothing survives
    expect(itemEdgeSpan([])).toEqual([0, 0]);
  });

  test("a row carrying a [N] chip is NOT blank (the missing-marker bug)", () => {
    // An assistant node that carries tool calls has no text of its own — the
    // reply IS the calls. It rendered as one zero-segment row, and the span
    // trimmed it away, so its [N] chip never painted and the transcript jumped
    // [2] think -> [4] tool with [3] missing. The chip is the node's address
    // (what you click to view or revert it), so it keeps the row alive.
    const chip = { label: "[3]", bg: "blue", fg: "white", w: 3 };
    expect(itemEdgeSpan([{ segs: [], marker: chip }])).toEqual([0, 1]); // kept
    expect(itemEdgeSpan([{ segs: [] }])).toEqual([1, 1]); // a blank without a chip still trims
    // a chip row bracketed by blanks keeps only itself
    expect(
      itemEdgeSpan([{ segs: [] }, { segs: [], marker: chip }, { segs: [] }]),
    ).toEqual([1, 2]);
  });

  test("the window holds the transcript's real rows, at every scroll position", () => {
    // Geometry alone cannot catch a skipped-item accounting bug: `total` and
    // `scrollTop` stay honest while the rows inside the window drift, which
    // read as "the scrollbar says the bottom, the screen shows something else".
    // So compare the painted window against the rows built whole.
    const mdRows = (text: string, w: number): Row[] =>
      renderMarkdown(text).flatMap((m) =>
        wrapSegs(m, w).map((segs) => ({ segs })),
      );
    const strip = (it: any, w: number) => {
      const rows = mdRows(it.text, w);
      const [a, b] = itemEdgeSpan(rows);
      return rows.slice(a, b);
    };
    const items = Array.from({ length: 100 }, (_, k) => ({
      kind: "md",
      k,
      text: `message ${k} body\n`,
    }));
    const truth: Row[] = [];
    items.forEach((it, i) => {
      if (i) truth.push({ segs: [] }); // assemble's separator blank
      truth.push(...strip(it, 78));
    });

    const inp: FrameInput = {
      ...base,
      W: 80,
      H: 30,
      items,
      renderItem: strip,
      countItem: (it: any, w: number) => strip(it, w).length,
    };
    const vh = viewportHeight(inp);
    const at = (scrollTop: number, stick: boolean) => {
      const fr = computeFrame({ ...inp, scrollTop, stick });
      return fr.rows
        .slice(fr.winOffset, fr.winOffset + fr.vh)
        .map((r) => r.segs.map((s) => s.t).join(""));
    };
    const want = (from: number) =>
      truth.slice(from, from + vh).map((r) => r.segs.map((s) => s.t).join(""));

    const max = truth.length - vh;
    for (const scrollTop of [0, Math.floor(max / 2), max]) {
      expect(at(scrollTop, scrollTop === max)).toEqual(want(scrollTop));
    }
    // the reason this test exists: the bottom of the transcript is the last
    // content row, not `message 75` of 100
    expect(at(max, true).at(-1)).toContain("message 99");
  });
});

describe("scrollPositionLabel", () => {
  test("a transcript that fits has no position label", () => {
    expect(scrollPositionLabel(30, 0, 30)).toBeNull();
    expect(scrollPositionLabel(10, 0, 30)).toBeNull();
  });

  test("the live bottom has no position label", () => {
    expect(scrollPositionLabel(200, 150, 50)).toBeNull();
    expect(scrollPositionLabel(200, 999, 50)).toBeNull();
  });

  test("the first row of a scrollable transcript reads as top", () => {
    expect(scrollPositionLabel(200, 0, 50)).toBe("top");
    expect(scrollPositionLabel(200, -20, 50)).toBe("top");
  });

  test("the midpoint rounds to a percentage", () => {
    expect(scrollPositionLabel(200, 75, 50)).toBe("scrolled 50%");
    expect(scrollPositionLabel(200, 37, 50)).toBe("scrolled 25%");
    expect(scrollPositionLabel(200, 149, 50)).toBe("scrolled 99%");
  });
});

describe("scrollbarGeom / scrollbarScrollTop", () => {
  test("hidden when fits, thumb>=1 row", () => {
    expect(scrollbarGeom(10, 30, 0).showing).toBe(false);
    expect(scrollbarGeom(100000, 30, 0).th).toBe(1);
  });
  test("inverse maps press rows to offsets within range", () => {
    expect(scrollbarScrollTop(200, 20, 19)).toBe(180);
    expect(scrollbarScrollTop(200, 20, 0)).toBe(0);
  });
});

describe("pass-1 count memo (FrameInput.countCache)", () => {
  // computeFrame walks every item to sum row counts — twice, at W and W-2. On a
  // long session that dominated a streamed token even though a token changes no
  // item's row count. Measured at 8000 items: 2.68 ms/token without the memo,
  // 0.17 ms with it, and countItem calls drop from 16000 to 0.
  function rig(nItems: number, log = false) {
    const items: Array<{ kind: string; k: number }> = Array.from(
      { length: nItems },
      (_, i) => ({
        kind: i % 3 === 0 ? "user" : "md",
        k: i,
      }),
    );
    let rev = 0;
    let calls = 0;
    /** per-key row count override so a single item's count can move */
    const rows = new Map<number, number>();
    const changes: Array<{ version: number; from: number }> = [];
    const inp: any = {
      W: 120,
      H: 40,
      scrollTop: 1e9,
      stick: true,
      scrollbar: true,
      items,
      streamText: null,
      renderItem: () => [{ segs: [{ t: "x" }] }, { segs: [{ t: "y" }] }],
      countItem: (it: { k: number }) => {
        calls++;
        return rows.get(it.k) ?? 2;
      },
      renderStream: (t: string) => [{ segs: [{ t: t.slice(0, 20) }] }],
      countStream: (t: string) => Math.ceil(t.length / 120),
      inputRows: 1,
      caretRow: 0,
      INPUT_MAX_ROWS: 8,
      pendingCount: 0,
      countCache: log
        ? { version: () => rev, at: new Map(), changes }
        : { version: () => rev, at: new Map() },
    };
    return {
      computeFrame,
      inp,
      items,
      rows,
      changes,
      bump: () => rev++,
      /** a logged bump: `from` the lowest index whose row count may have moved */
      bumpFrom: (from: number) => {
        rev++;
        changes.push({ version: rev, from });
      },
      calls: () => calls,
      resetCalls: () => {
        calls = 0;
      },
    };
  }

  test("a streaming token does not recount items", () => {
    const g = rig(500);
    for (let i = 0; i < 10; i++) g.computeFrame(g.inp);
    g.resetCalls();
    for (let i = 0; i < 20; i++) {
      g.inp.streamText = "z".repeat(500 + i * 20);
      g.computeFrame(g.inp);
    }
    expect(g.calls()).toBe(0);
  });

  test("a version bump forces a recount", () => {
    const g = rig(500);
    g.computeFrame(g.inp);
    g.resetCalls();
    g.bump(); // an item's row count may have moved
    g.computeFrame(g.inp);
    expect(g.calls()).toBeGreaterThan(0);
  });

  test("the cached counts still add up to the same total", () => {
    // A cache that returns a WRONG total is worse than no cache: `total` drives
    // the scroll clamp and the scrollbar, so a stale one strands the last
    // screenful exactly the way the old count/paint mismatch did.
    const g = rig(300);
    const first = g.computeFrame(g.inp).total;
    for (let i = 0; i < 5; i++) {
      g.inp.streamText = "z".repeat(100 * (i + 1));
      g.computeFrame(g.inp);
    }
    const withStream = g.computeFrame(g.inp).total;
    expect(withStream).toBe(first + Math.ceil(500 / 120));
  });

  test("both widths the scrollbar decision uses are memoized separately", () => {
    const g = rig(300);
    // an overflowing transcript is counted ONLY at W-2 (the width the frame is
    // built at), so one pass per width is all a resize pays for
    g.computeFrame(g.inp);
    g.resetCalls();
    g.computeFrame(g.inp);
    expect(g.calls()).toBe(0); // the width in use hits cache
  });

  test("an overflowing transcript is counted once, not twice", () => {
    // A resize used to count at W, see it overflow, then recount at W-2 — two
    // full wraps of the session for a decision the narrow count alone settles.
    const g = rig(300);
    g.computeFrame(g.inp);
    expect(g.calls()).toBe(300); // one pass at W-2, not 600
  });

  test("a short transcript still gets the W check", () => {
    // When W-2 does not overflow, W may still overflow: that check is what
    // decides whether the scrollbar strip shows at all.
    const g = rig(5);
    g.computeFrame(g.inp);
    // counted at W-2 (fits) then at W (the deciding check)
    expect(g.calls()).toBe(10);
  });

  // An invalidation log tells pass 1 WHERE the change was: an appended item or
  // a touched item at index 400 resumes at 400 instead of recounting the 400
  // settled items before it. Without the log the same bump recounts everything.
  test("a logged frontier resumes the recount at that item", () => {
    const g = rig(500, true);
    g.computeFrame(g.inp); // one pass at W-2 (the transcript overflows)
    g.resetCalls();
    g.bumpFrom(400);
    g.computeFrame(g.inp);
    // 100 tail items, not 500
    expect(g.calls()).toBe(100);
  });

  test("the frontier recount still produces the same total", () => {
    const g = rig(200, true);
    const before = g.computeFrame(g.inp).total;
    // grow one item in the tail: 2 rows -> 5 (index 151 is already an "md")
    g.rows.set(151, 5);
    g.bumpFrom(151);
    const after = g.computeFrame(g.inp).total;
    expect(after).toBe(before + 3);
    // and the total matches a cold recount of the same data
    const cold = rig(200, true);
    cold.rows.set(151, 5);
    expect(cold.computeFrame(cold.inp).total).toBe(after);
  });

  // A log that cannot place the change (a missing version: the host bumped
  // without recording, or the log was trimmed past the entry's version) must
  // fall back to a full recount — a wrong `from` is the blank-bottom bug.
  test("a log gap falls back to a full recount", () => {
    const g = rig(300, true);
    g.computeFrame(g.inp);
    g.resetCalls();
    g.bump(); // unlogged bump
    g.computeFrame(g.inp);
    expect(g.calls()).toBe(300); // the one width in use recounts everything
  });

  test("an empty log falls back to a full recount", () => {
    const g = rig(300, true);
    g.computeFrame(g.inp);
    g.resetCalls();
    g.changes.length = 0; // log trimmed away
    g.bump();
    g.computeFrame(g.inp);
    expect(g.calls()).toBe(300);
  });
});
