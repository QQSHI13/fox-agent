import { describe, expect, test } from "bun:test";
import { buildInputLayout, caretPos, rowBufRange } from "../src/tui/wrap.ts";
import { wrapText } from "../src/tui/wrap.ts";
import { renderMarkdown, wrapCodeAware } from "../src/tui/markdown.ts";

// The editor's wrap parameters — the dock's rows are the lossless, full-width
// mode of the one kernel every TUI surface uses.
const wrapByWidth = (s: string, cols: number) =>
  wrapText(s, cols, { lossless: true, exactWidth: true, keepLeadSpaces: true });
import { charWidth } from "../src/tui/screen.ts";

const width = (s: string) =>
  [...s].reduce((a, c) => a + charWidth(c.codePointAt(0)!), 0);

/**
 * The invariant the caret must satisfy, checked over every cursor position of
 * a text: the caret lands on a row of ITS OWN logical line, and its column is
 * inside [0, rowW] — never negative (painted left of the text) and never past
 * the row's painted width. A caret at a wrap boundary belongs to the row that
 * ENDS there, so `colW === rowW` is legal; `colW === rowW + 1` is the consumed
 * break space and must have snapped back to the previous row.
 */
function check(text: string, maxCols: number) {
  const layout = buildInputLayout(text, maxCols);
  const chars = [...text];
  let li = 0;
  for (let cur = 0; cur <= chars.length; cur++) {
    const p = caretPos(layout, cur);
    const row = layout.rows[p.visRow];
    expect(row).toBeDefined();
    // the caret's logical line, recomputed independently of caretPos
    const expectLine = chars.slice(0, cur).filter((c) => c === "\n").length;
    expect(li).toBe(expectLine);
    expect(row.logical).toBe(expectLine);
    expect(p.colW).toBeGreaterThanOrEqual(0);
    expect(p.colW).toBeLessThanOrEqual(Math.max(row.rowW, 0));
    // startCol is a column in the LOGICAL LINE, not on screen: every visual
    // row is painted from its own left edge, so only colW is a screen
    // coordinate. (startCol + colW may legitimately exceed maxCols.)
    if (chars[cur] === "\n") li++;
  }
}

describe("input wrap + caret mapping", () => {
  test("caret at a wrap boundary stays on the row that ends there (the -1 column bug)", () => {
    // "aaaaaaaaaa bb" at 10: row 0 is "aaaaaaaaaa" (startCol 0, rowW 10); the
    // single space does not fit at the end of row 0, so it carries over and
    // row 1 is " bb" (startCol 10, rowW 3). The old code dropped that space
    // AND the old fallback took the line's LAST row for cursor 10, returning
    // colW = 10 - 11 = -1 — a caret painted left of the prompt arrow.
    const text = "aaaaaaaaaa bb";
    const layout = buildInputLayout(text, 10);
    expect(layout.rows.map((r) => [r.text, r.startCol, r.rowW])).toEqual([
      ["aaaaaaaaaa", 0, 10],
      [" bb", 10, 3],
    ]);
    // Cursor 10 sits just BEFORE the space that wrapped onto row 1, so it maps
    // to row 1 column 0 (the space's own cell). Painting it at row 0 column 10
    // would put it one cell past the box interior (x = 3 + maxCols), outside
    // the input area. The old code produced colW = -1 for this caret.
    expect(caretPos(layout, 10)).toEqual({ visRow: 1, colW: 0 });
    expect(caretPos(layout, 11)).toEqual({ visRow: 1, colW: 1 }); // just past the space
    expect(caretPos(layout, 12)).toEqual({ visRow: 1, colW: 2 }); // the "b"
    expect(caretPos(layout, 14)).toEqual({ visRow: 1, colW: 3 }); // past EOL clamps to the end
  });

  test("a caret at the end of a row that fills the width stays inside the box", () => {
    // No space to carry: the row is exactly maxCols wide. The caret at its end
    // must not paint at x = 3 + maxCols (outside the box).
    const text = "x".repeat(10);
    const layout = buildInputLayout(text, 10);
    const p = caretPos(layout, 10);
    expect(layout.rows[p.visRow].startCol + p.colW).toBe(10);
    // and with a following word, the caret before the break space maps into the
    // next row (never a negative column)
    const t2 = "x".repeat(10) + " yy";
    const l2 = buildInputLayout(t2, 10);
    for (let c = 0; c <= t2.length; c++) {
      const q = caretPos(l2, c);
      expect(q.colW).toBeGreaterThanOrEqual(0);
      expect(q.colW).toBeLessThanOrEqual(Math.max(l2.rows[q.visRow].rowW, 0));
    }
  });

  test("caret at end of a logical line does not jump to another line", () => {
    const text = "first\nsecond";
    const layout = buildInputLayout(text, 40);
    expect(caretPos(layout, 5)).toEqual({ visRow: 0, colW: 5 }); // end of "first"
    expect(caretPos(layout, 6)).toEqual({ visRow: 1, colW: 0 }); // start of "second"
    expect(caretPos(layout, 12)).toEqual({ visRow: 1, colW: 6 });
  });

  test("leading spaces round-trip through the wrap", () => {
    const text = "    indented";
    const layout = buildInputLayout(text, 40);
    expect(layout.rows[0].text).toBe("    indented");
    expect(caretPos(layout, 4)).toEqual({ visRow: 0, colW: 4 });
  });

  test("an oversized word hard-splits, and its rows stay contiguous", () => {
    const text = "x".repeat(23);
    const layout = buildInputLayout(text, 10);
    expect(layout.rows.map((r) => r.text)).toEqual([
      "x".repeat(10),
      "x".repeat(10),
      "xxx",
    ]);
    check(text, 10);
  });

  test("the wrap round-trips: no character is ever dropped", () => {
    // The old space branch painted only the spaces that fit and DISCARDED the
    // rest, so the painted text stopped matching the buffer — every dropped
    // space shifted the caret a column left of what was typed, permanently.
    for (const text of [
      "a   b",
      "a          b",
      "x     y     z",
      "    lead",
      "trail    ",
    ]) {
      for (const cols of [8, 9, 10, 12, 20]) {
        const layout = buildInputLayout(text, cols);
        const painted = layout.rows.map((r) => r.text).join("");
        if (text.includes("\n")) continue;
        expect(painted).toBe(text);
      }
    }
    expect(wrapByWidth("a          b", 10)).toEqual(["a         ", " b"]);
  });

  test("rows of a line are contiguous (next.startCol === startCol + rowW)", () => {
    const text = "alpha   be gamma d   epsilon zeta eta theta";
    for (const cols of [8, 11, 20, 33]) {
      const layout = buildInputLayout(text, cols);
      for (let i = 1; i < layout.rows.length; i++) {
        const prev = layout.rows[i - 1];
        const row = layout.rows[i];
        if (row.logical !== prev.logical) continue;
        expect(row.startCol).toBe(prev.startCol + prev.rowW);
      }
    }
  });

  test("rowBufRange covers exactly the painted text of each row", () => {
    const text = "hello world again";
    const layout = buildInputLayout(text, 12);
    for (let v = 0; v < layout.rows.length; v++) {
      const [s, e] = rowBufRange(layout, v);
      expect([...text].slice(s, e).join("")).toBe(layout.rows[v].text);
    }
    expect(rowBufRange(layout, 0)).toEqual([0, 12]); // includes the break space it ends on
    expect(rowBufRange(layout, 1)).toEqual([12, 17]);
  });

  test("rowBufRange returns code-point indices that slice emoji and combining marks exactly", () => {
    // Regression: rowBufRange returned code-point counts from a manual walk,
    // and callers passed them to UTF-16 String.slice — cutting surrogate pairs
    // in half — while trailing zero-width combining marks fell past the last
    // row's rowW walk.
    const texts = [
      "🎉🎉🎉🎉🎉🎉 ab",
      "a\u0301aa\u0301e\u0301e\u0301\u0301a\u0301a\n\u0301a\u0301e\u0301a ́e\u0301éááa\né",
      "中文\u0301测试，后面还有🎉🎉文字  ",
      "x\n🎉\n\n中  文",
    ];
    for (const text of texts) {
      for (const cols of [4, 6, 8, 10]) {
        const layout = buildInputLayout(text, cols);
        const cps = [...text];
        for (let li = 0; li < layout.logical.length; li++) {
          const lineRows = layout.rows.filter((r) => r.logical === li);
          expect(lineRows.map((r) => r.text).join("")).toBe(layout.logical[li]);
        }
        for (let v = 0; v < layout.rows.length; v++) {
          const [s, e] = rowBufRange(layout, v);
          expect(cps.slice(s, e).join("")).toBe(layout.rows[v].text);
        }
        for (let cur = 0; cur <= cps.length; cur++) {
          const p = caretPos(layout, cur);
          const row = layout.rows[p.visRow];
          expect(row.logical).toBe(
            cps.slice(0, cur).filter((c) => c === "\n").length,
          );
          expect(p.colW).toBeGreaterThanOrEqual(0);
          expect(p.colW).toBeLessThanOrEqual(row.rowW);
        }
      }
    }
  });

  test("a combining mark never opens a wrapped row", () => {
    const rows = wrapText("中文\u0301测试", 4);
    for (const r of rows.slice(1)) expect(r.codePointAt(0)!).not.toBe(0x0301);
    expect(rows.join("")).toBe("中文\u0301测试");
  });

  test("hard cuts never split emoji ZWJ sequences, flags, skin tones or accents", () => {
    const seg = new Intl.Segmenter("en", { granularity: "grapheme" });
    const cases: [string, number][] = [
      ["👨‍👩‍👦‍👦".repeat(12), 20], // family ZWJ sequences (8 cols each in charWidth)
      ["👨‍👩‍👦".repeat(12), 10], // 3-person ZWJ sequences
      ["🇨🇳🇺🇸🇯🇵🇬🇧🇫🇷🇩🇪", 10], // flags (width 1 per regional indicator here)
      ["🇨🇳🇺🇸🇯🇵🇬🇧🇫🇷🇩🇪", 11], // odd budget lands mid-flag without the guard
      ["👍🏽".repeat(15), 14], // emoji + skin-tone modifier
      ["e\u0301".repeat(20), 11], // base + combining accent
    ];
    for (const [text, cols] of cases) {
      const rows = wrapText(text, cols, { exactWidth: true });
      expect(rows.join("")).toBe(text); // lossless
      const clusters = [...seg.segment(text)].map((s) => s.segment);
      for (const r of rows) {
        // every output row must be a concatenation of whole grapheme clusters
        let rem = r;
        for (const c of clusters) {
          if (rem.startsWith(c)) rem = rem.slice(c.length);
        }
        expect(rem).toBe("");
      }
    }
  });

  test("an oversized single grapheme on a tiny column still makes progress losslessly", () => {
    // One family emoji is 8 columns by charWidth; on a 4-col line no clean
    // boundary fits, so the wrap must fall back rather than loop or drop it.
    const text = "👨‍👩‍👦‍👦👨‍👩‍👦‍👦";
    const rows = wrapText(text, 4, { exactWidth: true });
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.join("")).toBe(text);
  });

  test("invariant holds across a fuzz of word boundaries, spaces and CJK", () => {
    const alphabet = ["a", "b", "xy", " ", "  ", "中", "日本語", "😀", "\n"];
    let seed = 1234567;
    const rnd = (n: number) => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed % n;
    };
    for (let iter = 0; iter < 600; iter++) {
      let text = "";
      const parts = 1 + rnd(8);
      for (let i = 0; i < parts; i++) text += alphabet[rnd(alphabet.length)];
      const maxCols = 8 + rnd(24);
      check(text, maxCols);
    }
  });

  test("invariant holds for every prefix of a long line", () => {
    const words = [
      "alpha",
      "be",
      "gamma",
      "d",
      "epsilon",
      "zeta",
      "eta",
      "theta",
    ];
    let text = "";
    for (let i = 0; i < 40; i++)
      text += words[i % words.length] + (i % 3 === 0 ? "   " : " ");
    for (let n = 0; n <= text.length; n++) {
      for (const cols of [8, 11, 20, 33]) {
        const layout = buildInputLayout(text.slice(0, n), cols);
        const p = caretPos(layout, n);
        const row = layout.rows[p.visRow];
        expect(row).toBeDefined();
        expect(p.colW).toBeGreaterThanOrEqual(0);
        expect(p.colW).toBeLessThanOrEqual(Math.max(row.rowW, 0));
      }
    }
  });

  test("wrapByWidth never paints more than maxCols", () => {
    for (let iter = 0; iter < 200; iter++) {
      const text = "word ".repeat(iter % 17) + "x".repeat(iter % 23);
      const cols = 8 + (iter % 20);
      for (const line of wrapByWidth(text, cols))
        expect(width(line)).toBeLessThanOrEqual(cols);
    }
  });
});

describe("an oversized token after prose fills the line instead of wasting it", () => {
  // Reported: "when you have a block with spaces, then starts a block without
  // spaces, the rest of the last line with spaces is wasted, blank". A path,
  // URL or JSON blob longer than a whole line used to break BEFORE itself even
  // though a fresh line could not hold it either — so the remaining columns of
  // the prose line went blank for nothing.
  const fill = (text: string, cols: number) =>
    wrapText(text, cols).map(
      (l) => l + " ".repeat(Math.max(0, cols - [...l].length)),
    );

  test("a path after prose continues on the same line", () => {
    const cols = 40;
    const rows = fill(
      "we call some/very/long/path/without/spaces/anywhere/at/all/ok now",
      cols,
    );
    // was: ["we call", "some/very/long/path/without/spaces/anyw", "..."] with a
    // 31-column hole after "we call"
    expect(rows.length).toBe(2);
    expect(rows[0].trimEnd()).toBe("we call some/very/long/path/without/spa");
  });

  test("no line is left blank when the following token overflows", () => {
    const cols = 30;
    const rows = fill(
      "check a/very/long/path/with/no/spaces/in/it/whatsoever/ok.txt please",
      cols,
    );
    for (const r of rows) expect(r.trim().length).toBeGreaterThan(0);
    // every row but the last uses at least half the width: no wasted tail
    for (const r of rows.slice(0, -1))
      expect(r.trimEnd().length).toBeGreaterThan(cols / 2);
  });

  test("a word that WOULD fit on a fresh line still wraps before itself", () => {
    // The fix must not turn ordinary word wrap into mid-word splitting: "aaa"
    // fits on an empty line, so it moves there whole. (The trailing space on a
    // soft break is pre-existing: the space branch keeps a run that fits, and
    // nothing trims it. Verified against the wrap before this fix.)
    const rows = wrapText("1 2 3 4 5 6 7 8 9 aaa", 12);
    expect(rows).toEqual(["1 2 3 4 5 6 ", "7 8 9 aaa"]);
  });

  test("a lone oversized word still hard-splits with no data lost", () => {
    const cols = 10;
    const rows = wrapText("x".repeat(25), cols);
    expect(rows.join("")).toBe("x".repeat(25));
    for (const r of rows) expect(width(r)).toBeLessThanOrEqual(cols);
  });

  test("wide glyphs that cannot fit a one-column gap move to the next line", () => {
    // A CJK char is 2 columns; a 1-column remainder cannot take it, and the
    // loop must still make progress rather than spin.
    const rows = wrapText("abcdefghi 漢字漢字", 12);
    expect(rows.join("").replace(/ /g, "")).toBe("abcdefghi漢字漢字");
    for (const r of rows) expect(width(r)).toBeLessThanOrEqual(12);
  });
});

describe("a CJK run wraps mid-paragraph instead of jumping to a fresh line", () => {
  // Reported: English prose followed by a long Chinese paragraph (no spaces)
  // put a line break after the English. The CJK run was one unbreakable
  // "word", so when it did not fit the rest of the line the wrap broke before
  // it — leaving the English line short and, at some widths, a lone trailing
  // space. CJK has no spaces but every glyph boundary is a legal break.
  const cn = "这是一个很长的中文段落没有空格所以会被当成一个巨大的词来处理看看会不会换行";

  test("the line is filled, not broken after the English", () => {
    for (const cols of [40, 60, 70, 80]) {
      const rows = wrapText(`a few english words ${cn}`, cols);
      expect(rows[0].trimEnd().startsWith("a few english words 这是")).toBe(true);
      // every row but the last uses the column (one reserved for the ragged edge)
      for (const r of rows.slice(0, -1))
        expect(width(r)).toBeGreaterThan(cols - 6);
      expect(rows.join("").replace(/ /g, "")).toBe(
        `afewenglishwords${cn}`.replace(/ /g, ""),
      );
      for (const r of rows) expect(width(r)).toBeLessThanOrEqual(cols);
    }
  });

  test("a bullet item keeps its marker on the first row and fills it", () => {
    const rows = renderMarkdown(`- a few english words ${cn}`, undefined, 60)
      .flatMap((r) => wrapCodeAware(r, 60))
      .map((r) => r.map((s) => s.t).join(""));
    expect(rows.length).toBe(2);
    expect(rows[0].startsWith("• a few english words 这是")).toBe(true);
    expect(rows[1]).not.toContain("•"); // no orphan bullet on the continuation
    for (const r of rows) expect(width(r)).toBeLessThanOrEqual(59);
  });

  test("a nested bullet keeps its indentation through the wrap", () => {
    const rows = renderMarkdown(`  - nested ${cn}`, undefined, 60)
      .flatMap((r) => wrapCodeAware(r, 60))
      .map((r) => r.map((s) => s.t).join(""));
    expect(rows.length).toBeGreaterThan(1);
    expect(rows[0].trimStart().startsWith("• nested 这是")).toBe(true);
  });

  test("an English word is still not split when it fits a fresh line", () => {
    const rows = wrapText("alpha beta gamma delta epsilon", 20);
    for (const r of rows) expect(r.trim().split(" ").every((w) => r.includes(w))).toBe(true);
    expect(rows.join(" ").replace(/\s+/g, " ").trim()).toBe(
      "alpha beta gamma delta epsilon",
    );
  });

  test("a line never starts with closing punctuation", () => {
    // 15 CJK glyphs = 30 columns; at 20 columns a naive per-glyph cut would put
    // "，" at the start of row 1
    const rows = wrapText("中文段落测试，后面还有更多文字", 20);
    for (const r of rows.slice(1)) expect("，。、；：？！）」』】".includes(r[0])).toBe(false);
  });

  test("kinsoku back-off: the glyph before the punctuation wraps with it", () => {
    // 9 glyphs + a comma = 20 cols; at width 20 the wrap budget is 19, so the
    // comma cannot fit. Rather than start row 1 with "，", one glyph is pushed
    // down so the comma stays attached to 九.
    const rows = wrapText("一二三四五六七八九，后面还有文字", 20);
    expect(rows[0]).toBe("一二三四五六七");
    expect(rows[1].startsWith("八九，")).toBe(true);
  });

  test("a run of punctuation with no legal break anywhere still fills the line", () => {
    // 40 commas: every boundary is illegal, so the rule is dropped and the
    // column is used (9 glyphs = 18 cols). The alternative — back off forever —
    // would emit 2-glyph rows or fail to make progress.
    for (const s of ["，".repeat(40), "（".repeat(40), "。）".repeat(20)]) {
      const rows = wrapText(s, 20);
      expect(rows.join("")).toBe(s);
      for (const r of rows.slice(0, -1)) expect(width(r)).toBe(18);
    }
  });
});
