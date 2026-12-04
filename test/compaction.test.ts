import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fox-test-"));
  process.env.FOX_AGENT_HOME = dir;
  process.env.FOX_AGENT_CONFIG = join(dir, "config.toml");
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  delete process.env.FOX_AGENT_HOME;
  delete process.env.FOX_AGENT_CONFIG;
});

const SUMMARY = "Context: prior work. What we did: stuff. Current state: mid-task. User preferences: none.";

/** A ChatFn that streams the fixed summary — no network. ChatFn is an async
 *  generator yielding text deltas then a done event. */
const summaryChat = (async function* () {
  yield { type: "text", delta: SUMMARY };
  yield { type: "done" };
}) as unknown as import("../src/providers/types.ts").ChatFn;
// maybeCompact only reads cfg.model; the rest of Config is irrelevant here.
const CFG = { model: "m1" } as never;

// The estimate is content-only (chars/4, no system-prompt floor), so an N-char
// message is ~N/4 tokens. Numbers below are chosen with margin around that.
function policy(over: Partial<import("../src/context/compaction.ts").CompactionPolicy> = {}) {
  return {
    enabled: true,
    reactiveAt: 0.5, // 0.5 × 40000 = 20000 tokens
    hardAt: 0.95, // 38000
    keepTurns: 3,
    keepTurnsHard: 1,
    summaryToolChars: 500,
    emergencyToolChars: 4000,
    ...over,
  };
}

/** Seed `turns` user+assistant pairs, each message `chars` long. Returns the seqs. */
async function seed(sid: string, turns: number, chars: number) {
  const { appendMessage } = await import("../src/store/db.ts");
  const body = "x".repeat(chars);
  const seqs: { user: number; assistant: number }[] = [];
  let parent: string | null = null;
  for (let i = 0; i < turns; i++) {
    const u = appendMessage(sid, { parent_id: parent, role: "user", content: `${body} u${i}`, tokens: 0 });
    const a = appendMessage(sid, { parent_id: u.id, role: "assistant", content: `${body} a${i}`, tokens: 0 });
    seqs.push({ user: u.seq, assistant: a.seq });
    parent = a.id;
  }
  return seqs;
}

describe("context compaction", () => {
  test("reactive: folds old turns into one reversible summary, keeping recent turns", async () => {
    const { createSession, undoOp } = await import("../src/store/db.ts");
    const { projectView } = await import("../src/context/view.ts");
    const { estimateViewTokens } = await import("../src/context/budget.ts");
    const { maybeCompact } = await import("../src/context/compaction.ts");

    const s = createSession("/tmp", "m1");
    const seqs = await seed(s.id, 12, 4000); // ~24000 tokens > 20000 reactive line

    const before = estimateViewTokens(s.id);
    const out = await maybeCompact({ sessionId: s.id, cfg: CFG, chat: summaryChat, policy: policy(), contextWindow: 40_000 });
    const after = estimateViewTokens(s.id);

    expect(out.compacted).toBe(true);
    expect(out.stage).toBe("reactive");
    expect(out.beforeTokens).toBe(before);
    expect(after).toBeLessThan(before);

    const view = projectView(s.id);
    const visible = view.filter((n) => !n.deleted);
    const summaryNode = visible.find((n) => n.msg.role === "user" && n.content.includes(SUMMARY));
    expect(summaryNode).toBeDefined();
    expect(summaryNode!.msg.seq).toBe(seqs[0]!.user); // summary lands on the first old user node
    // The recent 3 turns are untouched and visible.
    for (const t of seqs.slice(-3)) {
      expect(view.find((n) => n.msg.seq === t.user)!.deleted).toBe(false);
      expect(view.find((n) => n.msg.seq === t.assistant)!.deleted).toBe(false);
    }
    // The log is append-only: nothing was removed, only ops appended.
    expect(view.length).toBe(24);

    // Reversible: /undo brings every folded turn back (undoOp returns the label).
    expect(undoOp(s.id)).toBeTruthy();
    const restored = projectView(s.id);
    expect(restored.every((n) => !n.deleted)).toBe(true);
    expect(restored.find((n) => n.msg.seq === seqs[0]!.user)!.content).not.toContain(SUMMARY);
  });

  test("no-op when disabled", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const { maybeCompact } = await import("../src/context/compaction.ts");
    const s = createSession("/tmp", "m1");
    await seed(s.id, 12, 4000);
    const out = await maybeCompact({ sessionId: s.id, cfg: CFG, chat: summaryChat, policy: policy({ enabled: false }), contextWindow: 40_000 });
    expect(out.compacted).toBe(false);
    expect(out.reason).toBe("disabled");
  });

  test("no-op when under the reactive threshold", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const { maybeCompact } = await import("../src/context/compaction.ts");
    const s = createSession("/tmp", "m1");
    await seed(s.id, 12, 4000);
    // A huge window: 0.5 of it is far above the seeded ~24k tokens.
    const out = await maybeCompact({ sessionId: s.id, cfg: CFG, chat: summaryChat, policy: policy(), contextWindow: 1_000_000 });
    expect(out.compacted).toBe(false);
    expect(out.reason).toBe("under threshold");
  });

  test("no-op when there are not enough turns to fold", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const { maybeCompact } = await import("../src/context/compaction.ts");
    const s = createSession("/tmp", "m1");
    await seed(s.id, 2, 15000); // ~15000 tokens, over the 0.3 line, but only 2 turns
    const out = await maybeCompact({
      sessionId: s.id,
      cfg: CFG,
      chat: summaryChat,
      policy: policy({ reactiveAt: 0.3, keepTurns: 5 }),
      contextWindow: 40_000,
    });
    expect(out.compacted).toBe(false);
    expect(out.code).toBe("not-enough-turns");
    expect(out.reason).toContain("nothing older than the last 5");
  });

  test("hard: emergency-truncates a giant tool result when folding is not enough", async () => {
    const { createSession, appendMessage } = await import("../src/store/db.ts");
    const { estimateViewTokens } = await import("../src/context/budget.ts");
    const { maybeCompact } = await import("../src/context/compaction.ts");
    const { projectView } = await import("../src/context/view.ts");

    const s = createSession("/tmp", "m1");
    await seed(s.id, 2, 200); // a couple of small turns
    // A turn whose tool result is gigantic — paired with its assistant call, so
    // it is NOT an orphan (orphans render to nothing and are never counted).
    const u = appendMessage(s.id, { parent_id: null, role: "user", content: "run it", tokens: 0 });
    const a = appendMessage(s.id, {
      parent_id: u.id,
      role: "assistant",
      content: "running",
      tool_calls: JSON.stringify([{ id: "call_1", name: "bash", arguments: "{}" }]),
      tokens: 0,
    });
    const huge = appendMessage(s.id, {
      parent_id: a.id,
      role: "tool",
      tool_call_id: "call_1",
      content: "Y".repeat(200_000), // ~50k tokens, dwarfs everything and the hard line
      tokens: 0,
    });

    const ctx = 40_000; // hardAt 0.95 = 38000
    const out = await maybeCompact({
      sessionId: s.id,
      cfg: CFG,
      chat: summaryChat,
      policy: policy({ keepTurns: 1, keepTurnsHard: 1 }),
      contextWindow: ctx,
    });
    expect(out.compacted).toBe(true);
    expect(out.stage).toBe("hard");

    // The tool result was cut down and carries the truncation marker, and is
    // still present (truncated, not deleted).
    const node = projectView(s.id).find((n) => n.msg.seq === huge.seq)!;
    expect(node.deleted).toBe(false);
    expect(node.content.length).toBeLessThan(10_000);
    expect(node.content).toContain("truncated");

    // And the view now fits under the hard line.
    expect(estimateViewTokens(s.id)).toBeLessThan(ctx * 0.95);
  });

  test("the cutoff never splits a tool call/result pair", async () => {
    const { createSession, appendMessage } = await import("../src/store/db.ts");
    const { projectView } = await import("../src/context/view.ts");
    const { maybeCompact } = await import("../src/context/compaction.ts");

    const s = createSession("/tmp", "m1");
    const body = "z".repeat(4000);
    let parent: string | null = null;
    for (let i = 0; i < 8; i++) {
      const u = appendMessage(s.id, { parent_id: parent, role: "user", content: `${body} u${i}`, tokens: 0 });
      const a = appendMessage(s.id, {
        parent_id: u.id,
        role: "assistant",
        content: `${body} a${i}`,
        // arguments is a JSON STRING, as the provider stores it
        tool_calls: JSON.stringify([{ id: `call_${i}`, name: "bash", arguments: "{}" }]),
        tokens: 0,
      });
      appendMessage(s.id, { parent_id: a.id, role: "tool", tool_call_id: `call_${i}`, content: `${body} r${i}`, tokens: 0 });
      parent = a.id;
    }

    const out = await maybeCompact({ sessionId: s.id, cfg: CFG, chat: summaryChat, policy: policy({ keepTurns: 2 }), contextWindow: 40_000 });
    expect(out.compacted).toBe(true);

    // Every visible tool result still has its assistant (with the matching
    // tool_call) visible just before it — no orphans.
    const view = projectView(s.id).filter((n) => !n.deleted);
    for (let i = 0; i < view.length; i++) {
      const n = view[i]!;
      if (n.msg.role !== "tool") continue;
      const prev = view[i - 1];
      expect(prev).toBeDefined();
      expect(prev!.msg.role).toBe("assistant");
      expect(prev!.msg.tool_calls ?? "").toContain(n.msg.tool_call_id!);
    }
  });
});
