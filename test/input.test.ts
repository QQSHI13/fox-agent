import { describe, expect, test } from "bun:test";
import { createInputModule, type InputModule } from "../src/tui/input.ts";

function inputFor(text: string, width = 20): InputModule {
  const mod: InputModule = createInputModule({
    display: () => text,
    isSecret: () => false,
    width: () => width,
    markDirty: () => {},
    dockGeom: () => ({
      layout: mod.inputLayout(),
      firstShown: 0,
      inputTop: 0,
      shownCount: 8,
    }),
  });
  return mod;
}

describe("input module caret geometry", () => {
  // Regression: a logical line that fills the full wrap width and then has a
  // space used to drop that space onto a second row with startCol one past the
  // first row's width. The caret before the wrapped space then computed
  // colW = -1 and painted left of the prompt arrow. The editor wrap is lossless:
  // the space is the first cell of the next visual row.
  test("caret at a full-width wrap stays inside the input box", () => {
    const text = "aaaaaaaaaaaaaaaa bb";
    const mod = inputFor(text);
    const layout = mod.inputLayout();

    expect(layout.rows.map((r) => [r.text, r.startCol, r.rowW])).toEqual([
      ["aaaaaaaaaaaaaaaa", 0, 16],
      [" bb", 16, 3],
    ]);
    expect(mod.caretPos(layout, 16)).toEqual({ visRow: 1, colW: 0 });
    expect(mod.caretPos(layout, 17)).toEqual({ visRow: 1, colW: 1 });
    expect(mod.caretPos(layout, 19)).toEqual({ visRow: 1, colW: 3 });
  });

  test("clicking and moving vertically after an emoji lands on code-point indices", () => {
    // Regression: inputIndexAt sliced inputText() by code-point offsets in
    // UTF-16 units, so after "🎉" every click and up/down move landed one
    // index too far right (and could slice inside a surrogate pair).
    const text = "🎉🎉 abc\n🎉 def";
    const mod = inputFor(text, 20);
    const layout = mod.inputLayout();
    // Row 0 is "🎉🎉 abc". Screen x=9 -> targetW = 9 - 3 = 6 cells: two emoji
    // (4) + space (1) + "a" (1) fit -> code-point index 4, which is "b".
    expect(mod.inputIndexAt(9, 0)).toBe(4);
    // Moving down from "b" (cp index 4) must land on logical line 1, at a
    // code-point index (7..12) — not a UTF-16 offset shifted by the emoji.
    const r = mod.moveCaretVertical(1, false, 4, null);
    expect([...text][r.cur]).not.toBe("\n");
    expect(r.cur).toBeGreaterThanOrEqual(7);
    expect(r.cur).toBeLessThanOrEqual(12);
    expect(mod.caretPos(layout, r.cur).visRow).toBe(1);
  });
});
