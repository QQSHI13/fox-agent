import { describe, expect, test } from "bun:test";
import { Picker, type PickerRow } from "../src/tui/picker.ts";

function rows(...ids: string[]): PickerRow[] {
  return ids.map((id) => ({ id, cells: [id], search: id }));
}

const ALL = { title: "t", allowNew: true, allowDelete: true, allowFork: true };

describe("picker selection", () => {
  test("arrows wrap, and an empty list has no selection to move", () => {
    const p = new Picker(rows("a", "b", "c"), ALL);
    expect(p.selected()!.id).toBe("a");
    p.key({ name: "down" });
    expect(p.selected()!.id).toBe("b");
    p.key({ name: "up" });
    p.key({ name: "up" });
    expect(p.selected()!.id).toBe("c"); // wrapped past the top
    p.key({ name: "down" });
    expect(p.selected()!.id).toBe("a");

    const empty = new Picker([], ALL);
    expect(empty.selectedIndex()).toBe(-1);
    expect(empty.selected()).toBeUndefined();
    expect(empty.key({ name: "down" })).toBeNull();
    expect(empty.key({ name: "return" })).toBeNull(); // nothing to choose
  });

  test("home/end/page move within bounds", () => {
    const p = new Picker(rows("a", "b", "c", "d", "e", "f", "g", "h"), ALL);
    p.key({ name: "end" });
    expect(p.selected()!.id).toBe("h");
    p.key({ name: "pageup" });
    expect(p.selected()!.id).toBe("c");
    p.key({ name: "pagedown" });
    expect(p.selected()!.id).toBe("h"); // clamped, not wrapped
    p.key({ name: "home" });
    expect(p.selected()!.id).toBe("a");
  });

  test("a selection past the end of a narrowed list still points at a visible row", () => {
    // the bug this guards: filter down to fewer rows than the stored index and
    // the highlight paints on nothing while enter chooses undefined
    const p = new Picker(rows("aa", "ab", "ba", "bb", "bc", "bd"), ALL);
    p.key({ name: "end" });
    expect(p.selected()!.id).toBe("bd");
    p.key({ ch: "a" }); // filter "a" -> aa, ab, ba
    expect(p.visible().map((r) => r.id)).toEqual(["aa", "ab", "ba"]);
    expect(p.selectedIndex()).toBe(2);
    expect(p.selected()!.id).toBe("ba");
    expect(p.key({ name: "return" })).toEqual({ kind: "choose", id: "ba" });
  });

  test("typing filters; backspace widens again", () => {
    const p = new Picker(rows("alpha", "beta", "gamma"), ALL);
    p.key({ ch: "a" });
    p.key({ ch: "m" });
    expect(p.filter()).toBe("am");
    expect(p.visible().map((r) => r.id)).toEqual(["gamma"]);
    p.key({ name: "backspace" });
    expect(p.filter()).toBe("a");
    expect(p.visible().map((r) => r.id)).toEqual(["alpha", "beta", "gamma"]);
    p.key({ name: "backspace" });
    expect(p.filter()).toBe("");
    // backspace on an empty filter is a no-op, not a cancel
    expect(p.key({ name: "backspace" })).toBeNull();
    expect(p.filter()).toBe("");
  });
});

describe("picker verbs", () => {
  test("enter chooses, ctrl+f forks, ctrl+n is new, escape and ctrl+c cancel", () => {
    const p = new Picker(rows("a", "b"), ALL);
    expect(p.key({ name: "return" })).toEqual({ kind: "choose", id: "a" });
    expect(p.key({ name: "f", ctrl: true })).toEqual({ kind: "fork", id: "a" });
    expect(p.key({ name: "n", ctrl: true })).toEqual({ kind: "new" });
    expect(p.key({ name: "escape" })).toEqual({ kind: "cancel" });
    expect(p.key({ name: "c", ctrl: true })).toEqual({ kind: "cancel" });
    expect(p.key({ name: "d", ctrl: true })).toEqual({ kind: "cancel" });
  });

  test("ctrl+a returns 'all' when the caller allows it", () => {
    const p = new Picker(rows("a", "b"), { ...ALL, allowAll: true });
    expect(p.key({ name: "a", ctrl: true })).toEqual({ kind: "all" });
    expect(p.footer()).toContain("^a all dirs");
  });

  test("plain verb letters filter even where the verb is allowed — verbs are ctrl-prefixed", () => {
    const p = new Picker(rows("fox", "next", "ax"), ALL);
    expect(p.key({ ch: "f" })).toBeNull();
    expect(p.key({ ch: "n" })).toBeNull();
    expect(p.key({ ch: "x" })).toBeNull();
    expect(p.filter()).toBe("fnx");
    // and the chords still fire on a narrowed list
    expect(p.key({ name: "a", ctrl: true })).toBeNull(); // allowAll not set -> dropped
    expect(p.filter()).toBe("fnx");
    expect(p.footer()).toContain("^f fork");
  });

  test("verbs the caller did not allow are dropped chords, not filter text", () => {
    const p = new Picker(rows("fnx"), { title: "t" });
    expect(p.key({ name: "f", ctrl: true })).toBeNull();
    expect(p.key({ name: "n", ctrl: true })).toBeNull();
    expect(p.key({ name: "x", ctrl: true })).toBeNull();
    expect(p.key({ name: "a", ctrl: true })).toBeNull();
    expect(p.filter()).toBe("");
    expect(p.footer()).not.toContain("fork");
    expect(p.footer()).not.toContain("delete");
  });

  test("delete arms a confirm, y fires it, anything else keeps the list", () => {
    const p = new Picker(rows("a", "b"), ALL);
    expect(p.key({ name: "x", ctrl: true })).toBeNull();
    expect(p.pendingConfirm()).toEqual({
      action: "delete",
      id: "a",
      label: "a",
    });
    expect(p.footer()).toMatch(/cannot be undone/);
    expect(p.key({ ch: "y" })).toEqual({ kind: "delete", id: "a" });
    expect(p.pendingConfirm()).toBeNull();

    // a stray key disarms without closing the picker or moving the selection
    p.key({ name: "x", ctrl: true }); // re-arm (selection never moved)
    expect(p.pendingConfirm()).toEqual({
      action: "delete",
      id: "a",
      label: "a",
    });
    p.key({ ch: "D" }); // a stray key while armed: disarms, never fires, never types
    expect(p.pendingConfirm()).toBeNull();
    expect(p.key({ name: "down" })).toBeNull();
    expect(p.pendingConfirm()).toBeNull();
    expect(p.selected()!.id).toBe("b");
    expect(p.filter()).toBe(""); // the disarming key was swallowed, not typed
  });

  test("an armed delete stays bound to the row it armed, not to the cursor", () => {
    // arming by index would let a filter edit slide a different session under
    // the cursor and `y` would destroy that one instead
    const p = new Picker(rows("keepme", "victim"), ALL);
    p.key({ name: "down" });
    p.key({ name: "x", ctrl: true });
    expect(p.pendingConfirm()!.id).toBe("victim");
    // a filter keystroke would land on `keepme` if this were index-based...
    expect(p.key({ ch: "y" })).toEqual({ kind: "delete", id: "victim" });
  });

  test("the current session cannot be armed for deletion", () => {
    const p = new Picker(
      [{ id: "live", cells: ["live"], search: "live", current: true }],
      ALL,
    );
    expect(p.key({ name: "x", ctrl: true })).toBeNull();
    expect(p.pendingConfirm()).toBeNull();
  });

  test("the confirm names the row, never its position in the list", () => {
    // the prompt used to take cells[0], which for a session list is the padded
    // list index — so an irreversible action asked "delete  2?", a number that
    // identifies nothing and that any filter keystroke renumbers
    const p = new Picker(
      [
        { id: "s-one", cells: [" 1", "s-one"], search: "s-one" },
        {
          id: "s-two",
          cells: [" 2", "s-two"],
          search: "s-two",
          label: 's-two "fix the login bug"',
        },
      ],
      ALL,
    );
    p.key({ name: "down" });
    p.key({ name: "x", ctrl: true });
    expect(p.footer()).toContain('s-two "fix the login bug"');
    expect(p.footer()).not.toMatch(/delete\s+2\?/);

    // and with no label supplied it falls back to the id, still not the index
    p.key({ name: "escape" });
    p.key({ name: "up" });
    p.key({ name: "x", ctrl: true });
    expect(p.pendingConfirm()!.label).toBe("s-one");
  });
});

describe("picker custom input rows", () => {
  const withInput = (): PickerRow[] => [
    ...rows("a", "b"),
    { id: "other", cells: ["other…"], search: "other", input: true },
  ];

  test("enter on an input row opens a box instead of choosing the row", () => {
    const p = new Picker(withInput(), ALL);
    p.key({ name: "end" });
    expect(p.selected()!.id).toBe("other");
    expect(p.key({ name: "return" })).toBeNull(); // nothing chosen yet
    expect(p.enteringValue()).toBe(""); // an empty box is a real state
    expect(p.footer()).toContain("type your answer");
    // and the row that opened it is still the selected one
    expect(p.selected()!.id).toBe("other");
  });

  test("keystrokes fill the box, never the filter, and enter returns the value", () => {
    const p = new Picker(withInput(), ALL);
    p.key({ name: "end" });
    p.key({ name: "return" });
    for (const ch of "hi x") p.key({ ch });
    expect(p.enteringValue()).toBe("hi x");
    expect(p.filter()).toBe(""); // the same keys would have been a query
    expect(p.visible().map((r) => r.id)).toEqual(["a", "b", "other"]);
    expect(p.key({ name: "return" })).toEqual({
      kind: "input",
      id: "other",
      value: "hi x",
    });
    expect(p.enteringValue()).toBeNull();
  });

  test("the value is trimmed, and an empty box hands the list back", () => {
    const p = new Picker(withInput(), ALL);
    p.key({ name: "end" });
    p.key({ name: "return" });
    p.key({ ch: " " });
    expect(p.key({ name: "return" })).toBeNull(); // whitespace only: no answer
    expect(p.enteringValue()).toBeNull();

    p.key({ name: "return" }); // box again
    p.key({ ch: "x" });
    expect(p.key({ name: "return" })).toEqual({
      kind: "input",
      id: "other",
      value: "x",
    });
  });

  test("escape leaves the box but not the picker; ctrl+c still quits", () => {
    const p = new Picker(withInput(), ALL);
    p.key({ name: "end" });
    p.key({ name: "return" });
    p.key({ ch: "a" });
    expect(p.key({ name: "escape" })).toBeNull();
    expect(p.enteringValue()).toBeNull();
    expect(p.selected()!.id).toBe("other"); // still in the chooser

    p.key({ name: "return" });
    expect(p.key({ name: "c", ctrl: true })).toEqual({ kind: "cancel" });
    expect(p.enteringValue()).toBeNull();
  });

  test("verbs are letters while the box is open", () => {
    const p = new Picker(withInput(), ALL);
    p.key({ name: "end" });
    p.key({ name: "return" });
    for (const ch of "xnf") p.key({ ch });
    expect(p.enteringValue()).toBe("xnf");
    expect(p.pendingConfirm()).toBeNull(); // x did not arm a delete
    expect(p.filter()).toBe("");
  });

  test("backspace edits the value by code point, so an emoji survives it", () => {
    const p = new Picker(withInput(), ALL);
    p.key({ name: "end" });
    p.key({ name: "return" });
    p.key({ ch: "a" });
    p.key({ ch: "😀" });
    expect(p.enteringValue()).toBe("a😀");
    p.key({ name: "backspace" });
    expect(p.enteringValue()).toBe("a"); // not "a\uD83D"
    p.key({ name: "backspace" });
    p.key({ name: "backspace" }); // empty: a no-op, never a cancel
    expect(p.enteringValue()).toBe("");
  });

  test("a plain row next to an input row still returns choose", () => {
    const p = new Picker(withInput(), ALL);
    expect(p.key({ name: "return" })).toEqual({ kind: "choose", id: "a" });
  });
});

describe("picker rows and window", () => {
  test("setRows keeps the place, and lands on the row that slid up after a delete", () => {
    const p = new Picker(rows("a", "b", "c"), ALL);
    p.key({ name: "down" }); // on "b"
    p.setRows(rows("a", "c")); // "b" deleted
    expect(p.selected()!.id).toBe("c"); // what moved into the slot
    expect(p.pendingConfirm()).toBeNull();

    // deleting the last row must not leave the selection off the end
    p.setRows(rows("a"));
    expect(p.selectedIndex()).toBe(0);
    p.setRows([]);
    expect(p.selectedIndex()).toBe(-1);
  });

  test("setRows follows a surviving selection when rows reorder", () => {
    const p = new Picker(rows("a", "b", "c"), ALL);
    p.key({ name: "down" });
    p.setRows(rows("c", "b", "a")); // recency shuffled under us
    expect(p.selected()!.id).toBe("b");
  });

  test("window keeps the selection visible and never over-runs the list", () => {
    const p = new Picker(
      rows(...Array.from({ length: 20 }, (_, i) => `r${i}`)),
      ALL,
    );
    let w = p.window(5);
    expect(w.rows).toHaveLength(5);
    expect(w.offset).toBe(0);
    expect(w.selRow).toBe(0);

    p.key({ name: "end" }); // r19
    w = p.window(5);
    expect(w.rows.at(-1)!.id).toBe("r19");
    expect(w.offset).toBe(15);
    expect(w.rows[w.selRow].id).toBe("r19");

    // fewer rows than the window: no scroll, no padding
    const short = new Picker(rows("a", "b"), ALL);
    expect(short.window(10)).toMatchObject({ offset: 0, selRow: 0 });
    expect(short.window(10).rows).toHaveLength(2);
    // a degenerate height must still produce a paintable row
    expect(short.window(0).rows).toHaveLength(1);
  });
});
