/**
 * The display projection is `projectView` with the bodies dropped.
 *
 * Later TUI work renders settled history from it without hydrating content, so
 * the two projections must agree on every visibility decision (op-hidden,
 * orphan, restore, replace) while a display node must carry NO message body.
 * The second half of every test here is the cache claim: a dropped entry must
 * rebuild to the identical projection from the metadata index alone.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeTmp } from "./fixtures/tmp.ts";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fox-display-"));
  process.env.FOX_AGENT_HOME = join(dir, ".fox");
  process.env.FOX_AGENT_CONFIG = join(join(dir, ".fox"), "config.toml");
});

afterEach(async () => {
  try {
    const { dropDisplayCache } = await import("../src/context/display.ts");
    dropDisplayCache();
  } catch {}
  try {
    const { dropViewCache } = await import("../src/context/view.ts");
    dropViewCache();
  } catch {}
  removeTmp(dir);
});

interface Seeded {
  id: string;
  assistantSeq: number;
}

/** user, assistant with two calls, both results, a think; then ops replay over them. */
async function seed(ops: boolean): Promise<Seeded> {
  const db = await import("../src/store/db.ts");
  const s = db.createSession(dir, "m1");
  db.appendMessage(s.id, {
    role: "user",
    content: "a question that is long enough",
    tokens: 5,
  });
  const assistant = db.appendMessage(s.id, {
    role: "assistant",
    content: "the answer to the question",
    tokens: 5,
    tool_calls: JSON.stringify([
      { id: "call_a", name: "read", arguments: "{}" },
      { id: "call_b", name: "grep", arguments: "{}" },
    ]),
  });
  db.appendMessage(s.id, {
    role: "tool",
    tool_call_id: "call_a",
    content: "result a",
    tokens: 5,
  });
  db.appendMessage(s.id, {
    role: "tool",
    tool_call_id: "call_b",
    content: "result b",
    tokens: 5,
  });
  db.appendMessage(s.id, {
    role: "think",
    content: "a private thought",
    tokens: 5,
  });
  if (ops) {
    db.appendOps(s.id, [
      { kind: "delete", ids: [assistant.seq], summary: "collapsed" },
    ]);
    db.appendOps(s.id, [{ kind: "restore", ids: [assistant.seq] }]);
    db.appendOps(s.id, [
      {
        kind: "replace",
        id: assistant.seq,
        content: "truncated answer",
        version: 1,
      },
    ]);
  }
  return { id: s.id, assistantSeq: assistant.seq };
}

describe("display projection parity", () => {
  test("display projection matches projectView visibility and orphan state", async () => {
    const { projectView } = await import("../src/context/view.ts");
    const { projectDisplay } = await import("../src/context/display.ts");
    const { id } = await seed(true);
    const full = projectView(id).map((n) => [
      n.msg.seq,
      n.msg.role,
      n.deleted,
      !!n.orphan,
      n.replaceVersion ?? 0,
    ]);
    const display = projectDisplay(id).map((n) => [
      n.seq,
      n.role,
      n.deleted,
      !!n.orphan,
      n.replaceVersion ?? 0,
    ]);
    expect(display).toEqual(full);
    for (const n of projectDisplay(id)) {
      expect("content" in n).toBe(false);
      expect(n.contentLen).toBeGreaterThan(0);
    }
  });

  test("op-hidden assistants orphan their tool results identically", async () => {
    const db = await import("../src/store/db.ts");
    const { projectView } = await import("../src/context/view.ts");
    const { projectDisplay } = await import("../src/context/display.ts");
    const { id, assistantSeq } = await seed(false);
    db.appendOps(id, [{ kind: "delete", ids: [assistantSeq] }]);

    const full = projectView(id).map((n) => [
      n.msg.seq,
      n.deleted,
      !!n.orphan,
      n.summary ?? "",
    ]);
    const display = projectDisplay(id).map((n) => [
      n.seq,
      n.deleted,
      !!n.orphan,
      n.summary ?? "",
    ]);
    expect(display).toEqual(full);
    // the two results are hidden as orphans, the user and think rows are not
    expect(display.filter((r) => r[1])).toHaveLength(3);
  });

  test("malformed tool_calls contribute no calls and degrades like projectView", async () => {
    const db = await import("../src/store/db.ts");
    const { projectView } = await import("../src/context/view.ts");
    const { projectDisplay } = await import("../src/context/display.ts");
    const s = db.createSession(dir, "m1");
    db.appendMessage(s.id, { role: "user", content: "question", tokens: 5 });
    db.appendMessage(s.id, {
      role: "assistant",
      content: "answer",
      tokens: 5,
      tool_calls: "{not json",
    });
    db.appendMessage(s.id, {
      role: "tool",
      tool_call_id: "call_x",
      content: "detached result",
      tokens: 5,
    });

    const full = projectView(s.id).map((n) => [
      n.msg.seq,
      n.deleted,
      !!n.orphan,
    ]);
    const display = projectDisplay(s.id).map((n) => [
      n.seq,
      n.deleted,
      !!n.orphan,
    ]);
    expect(display).toEqual(full);
    expect(display[2]).toEqual([3, true, true]);
  });
});

describe("display content projection", () => {
  test("contentRev marks any replace; replaceVersion only harness-derived ones", async () => {
    const db = await import("../src/store/db.ts");
    const { projectDisplay } = await import("../src/context/display.ts");
    const s = db.createSession(dir, "m1");
    const u = db.appendMessage(s.id, {
      role: "user",
      content: "original question",
      tokens: 5,
    });
    const a = db.appendMessage(s.id, {
      role: "assistant",
      content: "original answer",
      tokens: 5,
    });
    // ctx-style edit: a replace with NO version; harness-style: versioned.
    db.appendOps(s.id, [
      { kind: "replace", id: u.seq, content: "edited question" },
    ]);
    db.appendOps(s.id, [
      { kind: "replace", id: a.seq, content: "a summary", version: 1 },
    ]);
    const disp = projectDisplay(s.id);
    const un = disp.find((n) => n.seq === u.seq)!;
    const an = disp.find((n) => n.seq === a.seq)!;
    // Both re-render (contentRev set), but only the harness replace carries a version.
    expect(un.contentRev).toBeGreaterThan(0);
    expect(an.contentRev).toBeGreaterThan(0);
    expect(un.replaceVersion).toBeUndefined();
    expect(an.replaceVersion).toBe(1);
  });

  test("replacedContent returns the newest replace per seq, nothing for untouched nodes", async () => {
    const db = await import("../src/store/db.ts");
    const { replacedContent } = await import("../src/context/display.ts");
    const s = db.createSession(dir, "m1");
    const u = db.appendMessage(s.id, {
      role: "user",
      content: "original",
      tokens: 5,
    });
    const a = db.appendMessage(s.id, {
      role: "assistant",
      content: "answer",
      tokens: 5,
    });
    db.appendOps(s.id, [{ kind: "replace", id: u.seq, content: "first edit" }]);
    db.appendOps(s.id, [
      { kind: "replace", id: u.seq, content: "second edit" },
    ]); // newest wins
    const map = replacedContent(s.id);
    expect(map.get(u.seq)).toBe("second edit");
    expect(map.has(a.seq)).toBe(false);
  });

  // Regression: the cache key was `displayStamp` = `<lastMsgSeq>:<lastOpSeq>`, so
  // appending a MESSAGE row (the change almost every render follows) re-walked
  // and re-parsed the whole op log to rebuild an identical map — 8.88 ms at 1200
  // ops, called per rendered node from displayRow. Only ops can change it.
  test("a message append does not recompute the replace map", async () => {
    const db = await import("../src/store/db.ts");
    const { projectDisplay, replacedContent } =
      await import("../src/context/display.ts");
    const s = db.createSession(dir, "m1");
    const u = db.appendMessage(s.id, { role: "user", content: "q", tokens: 5 });
    db.appendOps(s.id, [{ kind: "replace", id: u.seq, content: "edited" }]);
    projectDisplay(s.id);
    const first = replacedContent(s.id);
    db.appendMessage(s.id, { role: "assistant", content: "a", tokens: 5 });
    projectDisplay(s.id);
    // identity: the same map object, so nothing was rebuilt
    expect(replacedContent(s.id)).toBe(first);
  });

  test("an incremental replace map equals a cold rebuild", async () => {
    const db = await import("../src/store/db.ts");
    const { dropDisplayCache, replacedContent } =
      await import("../src/context/display.ts");
    const s = db.createSession(dir, "m1");
    const ids = [1, 2, 3].map(
      (i) =>
        db.appendMessage(s.id, { role: "user", content: `m${i}`, tokens: 5 }).seq,
    );
    replacedContent(s.id); // warm with an empty op log
    db.appendOps(s.id, [
      { kind: "replace", id: ids[0], content: "a", version: 1 },
      { kind: "replace", id: ids[1], content: "b" },
    ]);
    const inc1 = [...replacedContent(s.id)];
    // a restore drops the entry (the original comes back), a later replace wins
    db.appendOps(s.id, [{ kind: "restore", ids: [ids[0]] }]);
    db.appendOps(s.id, [{ kind: "replace", id: ids[2], content: "c" }]);
    const inc2 = [...replacedContent(s.id)];

    dropDisplayCache(s.id);
    const cold = [...replacedContent(s.id)];
    expect(inc2).toEqual(cold);
    expect(inc1).toEqual([
      [ids[0], "a"],
      [ids[1], "b"],
    ]);
    expect(cold.map(([id]) => id).sort()).toEqual(
      [ids[1], ids[2]].sort((x, y) => x - y),
    );
  });
});

describe("display cache", () => {
  test("a dropped entry rebuilds to the identical projection", async () => {
    const { projectDisplay, dropDisplayCache } =
      await import("../src/context/display.ts");
    const { id } = await seed(true);
    const warm = projectDisplay(id).map((n) => [
      n.seq,
      n.role,
      n.deleted,
      !!n.orphan,
      n.replaceVersion ?? 0,
    ]);
    dropDisplayCache(id);
    const cold = projectDisplay(id).map((n) => [
      n.seq,
      n.role,
      n.deleted,
      !!n.orphan,
      n.replaceVersion ?? 0,
    ]);
    expect(cold).toEqual(warm);
  });

  test("incremental growth and ops match a cold replay", async () => {
    const db = await import("../src/store/db.ts");
    const { projectDisplay, dropDisplayCache } =
      await import("../src/context/display.ts");
    const { id, assistantSeq } = await seed(false);
    projectDisplay(id); // warm the metadata cache before the tail arrives

    db.appendMessage(id, { role: "user", content: "a follow up", tokens: 5 });
    db.appendOps(id, [{ kind: "delete", ids: [assistantSeq] }]);
    const warm = projectDisplay(id).map((n) => [n.seq, n.deleted, !!n.orphan]);

    dropDisplayCache(id);
    const cold = projectDisplay(id).map((n) => [n.seq, n.deleted, !!n.orphan]);
    expect(cold).toEqual(warm);
    expect(cold[cold.length - 1]).toEqual([6, false, false]);
  });

  test("the same array is reused while the entry stays warm", async () => {
    const { projectDisplay } = await import("../src/context/display.ts");
    const { id } = await seed(false);
    expect(projectDisplay(id)).toBe(projectDisplay(id));
  });

  test("a missing stamp is 0:0 and stamps change with each log", async () => {
    const db = await import("../src/store/db.ts");
    const { displayStamp, projectDisplay, dropDisplayCache } =
      await import("../src/context/display.ts");
    const { id } = await seed(false);
    expect(displayStamp(id)).toBe("0:0");
    projectDisplay(id);
    expect(displayStamp(id)).toBe("5:0");
    db.appendOps(id, [{ kind: "delete", ids: [2] }]);
    projectDisplay(id);
    expect(displayStamp(id)).toBe("5:1");
    dropDisplayCache();
    expect(displayStamp(id)).toBe("0:0");
  });

  // Regression: the read-only mirror polled displayStamp() FIRST and only
  // rebuilt on a stamp that never moved, because a resident projection's
  // watermark advances only when projectDisplay() replays the new rows. The
  // viewer then froze on history. Polling must project before reading.
  test("pollDisplayStamp advances a warm projection so a viewer sees new rows", async () => {
    const db = await import("../src/store/db.ts");
    const { displayStamp, pollDisplayStamp } =
      await import("../src/context/display.ts");
    const { id } = await seed(false);
    expect(pollDisplayStamp(id)).toBe("5:0");

    db.appendMessage(id, { role: "user", content: "a later row", tokens: 5 });
    // Cached-first would stay on 5:0 until some other refresh happened to
    // project; the poll itself must observe the new settled row.
    expect(displayStamp(id)).toBe("5:0");
    expect(pollDisplayStamp(id)).toBe("6:0");
    expect(displayStamp(id)).toBe("6:0");
  });
});
