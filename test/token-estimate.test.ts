/**
 * The context estimate is memoized, and a memo must not change the answer.
 *
 * `sessionContextTokens` is reached from the status bar's repaint path, which a
 * streamed token pushes on every delta and the spinner's 140 ms tick pushes
 * again. Before this cache, every one of those calls walked every character of
 * every visible body (measured 154 ms per walk on a 450-node session) and froze
 * the UI while a turn ran — on transcripts of any size, because the driver is
 * the running turn, not the history.
 *
 * Two layers make it cheap: a per-node memo (the char walk happens once per
 * node per version of its content) and a whole-view total keyed on the view
 * watermark. The properties worth pinning are therefore:
 *   1. the memoized answer is byte-identical to a cold walk — the estimate is
 *      used for the budget rail, so a cache that drifted would silently change
 *      when tools are taken away;
 *   2. every view mutation (append, delete, replace, restore) invalidates it.
 *      A stale total that outlived an op would keep reporting the pre-compaction
 *      size, which is exactly the number the compactor verifies against.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeTmp } from "./fixtures/tmp.ts";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fox-tokest-"));
  process.env.FOX_AGENT_HOME = join(dir, ".fox");
  process.env.FOX_AGENT_CONFIG = join(join(dir, ".fox"), "config.toml");
});

afterEach(async () => {
  const { dropViewCache } = await import("../src/context/view.ts");
  const { dropRenderCache } = await import("../src/context/render.ts");
  const { dropViewEstimateCache } = await import("../src/context/budget.ts");
  dropViewCache();
  dropRenderCache();
  dropViewEstimateCache();
  removeTmp(dir);
});

/** A session with `n` plain messages, all visible. */
async function seed(n = 6) {
  const db = await import("../src/store/db.ts");
  const s = db.createSession(dir, "m1");
  for (let i = 0; i < n; i++) {
    db.appendMessage(s.id, {
      parent_id: null,
      role: i % 2 ? "assistant" : "user",
      content: `message ${i} with some words in it`,
      tokens: 5,
    });
  }
  return s.id;
}

describe("estimateViewTokens caching", () => {
  test("a warm call equals a cold walk of the same view", async () => {
    const id = await seed();
    const { estimateViewTokens, dropViewEstimateCache } =
      await import("../src/context/budget.ts");

    const cold = estimateViewTokens(id);
    dropViewEstimateCache(id);
    const recomputed = estimateViewTokens(id);
    const warm = estimateViewTokens(id);

    expect(cold).toBeGreaterThan(0);
    expect(recomputed).toBe(cold);
    // the second of the two consecutive calls is served from the memo
    expect(warm).toBe(cold);
  });

  test("an appended message invalidates the total", async () => {
    const id = await seed();
    const db = await import("../src/store/db.ts");
    const { estimateViewTokens } = await import("../src/context/budget.ts");

    const before = estimateViewTokens(id);
    expect(estimateViewTokens(id)).toBe(before); // memoized

    db.appendMessage(id, {
      parent_id: null,
      role: "user",
      content: "a brand new question",
      tokens: 5,
    });
    const after = estimateViewTokens(id);

    expect(after).toBeGreaterThan(before);
  });

  test("a delete op invalidates the total", async () => {
    const id = await seed();
    const db = await import("../src/store/db.ts");
    const view = await import("../src/context/view.ts");
    const { estimateViewTokens } = await import("../src/context/budget.ts");

    const before = estimateViewTokens(id);
    const seqToHide = view.visibleNodes(view.projectView(id))[1]!.msg.seq;
    db.appendOps(id, [{ kind: "delete", ids: [seqToHide] }]);

    expect(estimateViewTokens(id)).toBeLessThan(before);
  });

  test("a replace op invalidates the total", async () => {
    const id = await seed();
    const db = await import("../src/store/db.ts");
    const view = await import("../src/context/view.ts");
    const { estimateViewTokens } = await import("../src/context/budget.ts");

    const before = estimateViewTokens(id);
    const seq = view.visibleNodes(view.projectView(id))[0]!.msg.seq;
    // replace with much shorter content: the estimate must follow the view, not
    // the immutable stored row
    db.appendOps(id, [{ kind: "replace", id: seq, content: "x" }]);

    expect(estimateViewTokens(id)).toBeLessThan(before);
  });

  test("a restore brings the total back", async () => {
    const id = await seed();
    const db = await import("../src/store/db.ts");
    const view = await import("../src/context/view.ts");
    const { estimateViewTokens } = await import("../src/context/budget.ts");

    const full = estimateViewTokens(id);
    const seq = view.visibleNodes(view.projectView(id))[1]!.msg.seq;
    db.appendOps(id, [{ kind: "delete", ids: [seq] }]);
    expect(estimateViewTokens(id)).toBeLessThan(full);
    db.appendOps(id, [{ kind: "restore", ids: [seq] }]);

    expect(estimateViewTokens(id)).toBe(full);
  });
});

describe("nodeTokenEstimate memo", () => {
  test("it follows content replaced on the node, not the stored row", async () => {
    const id = await seed();
    const view = await import("../src/context/view.ts");
    const render = await import("../src/context/render.ts");

    const nodes = view.visibleNodes(view.projectView(id));
    const n = nodes[0]!;
    const before = render.nodeTokenEstimate(n);

    // the view-level content is what a replace op installs; the memo keys on it
    n.content = "tiny";
    expect(render.nodeTokenEstimate(n)).toBeLessThan(before);
  });

  test("repeat calls on a large node are memoized, not re-walked", async () => {
    const db = await import("../src/store/db.ts");
    const view = await import("../src/context/view.ts");
    const render = await import("../src/context/render.ts");

    const s = db.createSession(dir, "m1");
    // one body large enough that an unmemoized walk is unmistakable
    db.appendMessage(s.id, {
      parent_id: null,
      role: "assistant",
      content: "word ".repeat(40_000),
      tokens: 5,
    });
    const n = view.visibleNodes(view.projectView(s.id))[0]!;

    render.nodeTokenEstimate(n); // cold: pays the char walk once
    const t0 = performance.now();
    for (let i = 0; i < 500; i++) render.nodeTokenEstimate(n);
    const elapsed = performance.now() - t0;

    // 500 unmemoized walks of 200KB would take tens of seconds; the memo makes
    // this microseconds. A generous bound so a slow CI box cannot make it flake.
    expect(elapsed).toBeLessThan(50);
  });
});
