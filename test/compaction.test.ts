// Compaction is a bundled plugin now: an auto-fold `beforeContext` hook plus a
// `/compact` command, both driving the same reversible view-op fold. These tests
// drive the plugin directly — the hook returns ops (the loop applies them), the
// command returns a `task` that applies them — so no live model or turn loop is
// needed. Hermetic: FOX_AGENT_HOME/CONFIG point at a tmp dir.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Config } from "../src/core/config.ts";
import type { ProviderConfig, ChatFn } from "../src/providers/types.ts";
import type { BeforeContextContext } from "../src/plugins/types.ts";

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

const SUMMARY =
  "Context: prior work. What we did: stuff. Current state: mid-task.";
/** A ChatFn that streams the fixed summary — no network. */
const summaryChat = async function* () {
  yield { type: "text", delta: SUMMARY };
  yield { type: "done" };
} as unknown as ChatFn;
const provider: ProviderConfig = { baseUrl: "", apiKey: "", model: "m1" };
const cfg = (over: Partial<Config> = {}): Config =>
  ({ compaction: true, compactKeepTurns: 3, ...over }) as unknown as Config;

/** Seed `turns` user+assistant pairs, each message `chars` long. */
async function seed(sid: string, turns: number, chars: number) {
  const { appendMessage } = await import("../src/store/db.ts");
  const body = "x".repeat(chars);
  let parent: string | null = null;
  for (let i = 0; i < turns; i++) {
    const u = appendMessage(sid, {
      parent_id: parent,
      role: "user",
      content: `${body} u${i}`,
      tokens: 0,
    });
    const a = appendMessage(sid, {
      parent_id: u.id,
      role: "assistant",
      content: `${body} a${i}`,
      tokens: 0,
    });
    parent = a.id;
  }
}

/** Build the BeforeContext the loop would hand the hook, from the live view. */
async function ctxFor(
  sid: string,
  stage: "none" | "warn" | "ctxOnly",
  config: Config,
): Promise<BeforeContextContext> {
  const { projectView, visibleNodes } = await import("../src/context/view.ts");
  const nodes = visibleNodes(projectView(sid)).map((n) => ({
    seq: n.msg.seq,
    role: n.msg.role,
    content: n.content,
    tokens: n.msg.tokens,
  }));
  return {
    sessionId: sid,
    step: 1,
    budget: {
      reported: 0,
      limit: 40000,
      ratio: stage === "none" ? 0.1 : 0.8,
      stage,
    },
    nodes,
    provider,
    chat: summaryChat,
    config,
  };
}

async function hook() {
  const { compactionPlugin } =
    await import("../src/plugins/bundled/compaction.ts");
  return compactionPlugin.hooks!.beforeContext!;
}

describe("compaction plugin — beforeContext auto-fold", () => {
  test("warn stage folds old turns into one reversible summary, keeping recent turns", async () => {
    const { createSession, applyViewOps, undoOp } =
      await import("../src/store/db.ts");
    const { projectView, visibleNodes } =
      await import("../src/context/view.ts");
    const s = createSession("/tmp", "m1");
    await seed(s.id, 12, 4000); // 12 turns, keep 3 → 9 fold

    const patch = await (await hook())(await ctxFor(s.id, "warn", cfg()));
    expect(patch?.ops?.length).toBeGreaterThan(0);
    applyViewOps(s.id, patch!.ops!, "compact");

    const view = visibleNodes(projectView(s.id));
    const summary = view.find((n) => n.content.includes(SUMMARY));
    expect(summary).toBeTruthy();
    expect(summary!.content).toContain("Summary of 9 earlier turn(s)");
    // the folded turns are replaced by the one summary node; the raw log is intact
    expect(view.length).toBe(24 - 18 + 1); // 24 nodes − 18 folded + 1 summary
    // reversible: /undo restores every folded turn
    undoOp(s.id);
    expect(visibleNodes(projectView(s.id)).length).toBe(24);
  });

  test("does not fire below the warn stage", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const s = createSession("/tmp", "m1");
    await seed(s.id, 12, 4000);
    expect(
      await (
        await hook()
      )(await ctxFor(s.id, "none", cfg())),
    ).toBeUndefined();
  });

  test("does not fire when disabled in config", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const s = createSession("/tmp", "m1");
    await seed(s.id, 12, 4000);
    expect(
      await (
        await hook()
      )(await ctxFor(s.id, "warn", cfg({ compaction: false }))),
    ).toBeUndefined();
  });

  test("does not fire when there are not enough turns to fold", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const s = createSession("/tmp", "m1");
    await seed(s.id, 3, 4000); // exactly keepTurns
    expect(
      await (
        await hook()
      )(await ctxFor(s.id, "warn", cfg())),
    ).toBeUndefined();
  });

  test("hard stage folds deeper (keepTurnsHard) than warn", async () => {
    const { createSession, applyViewOps } = await import("../src/store/db.ts");
    const { projectView, visibleNodes } =
      await import("../src/context/view.ts");
    const s = createSession("/tmp", "m1");
    await seed(s.id, 12, 4000);
    const patch = await (await hook())(await ctxFor(s.id, "ctxOnly", cfg()));
    applyViewOps(s.id, patch!.ops!, "compact");
    const summary = visibleNodes(projectView(s.id)).find((n) =>
      n.content.includes(SUMMARY),
    );
    // keepTurnsHard = 2, so 10 turns fold (vs 9 at warn with keepTurns 3)
    expect(summary!.content).toContain("Summary of 10 earlier turn(s)");
  });

  test("hard stage truncates an oversized tool result in the kept window", async () => {
    const { createSession, appendMessage, applyViewOps } =
      await import("../src/store/db.ts");
    const { projectView, visibleNodes } =
      await import("../src/context/view.ts");
    const s = createSession("/tmp", "m1");
    await seed(s.id, 4, 100); // recent turns small
    // a visible tool result: an assistant tool_call, then its (huge) result
    const a = appendMessage(s.id, {
      parent_id: null,
      role: "assistant",
      content: "",
      tokens: 0,
      tool_calls: JSON.stringify([{ id: "c1", name: "exec", arguments: "{}" }]),
    });
    appendMessage(s.id, {
      parent_id: a.id,
      role: "tool",
      content: "y".repeat(9000),
      tokens: 0,
      tool_call_id: "c1",
    });
    const patch = await (await hook())(await ctxFor(s.id, "ctxOnly", cfg()));
    applyViewOps(s.id, patch!.ops!, "compact");
    const tool = visibleNodes(projectView(s.id)).find(
      (n) => n.msg.role === "tool",
    );
    expect(tool!.content.length).toBeLessThan(9000);
    expect(tool!.content).toContain("truncated by compaction");
  });

  test("a failed summary is swallowed — never breaks the turn", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const s = createSession("/tmp", "m1");
    await seed(s.id, 12, 4000);
    const ctx = await ctxFor(s.id, "warn", cfg());
    ctx.chat = async function* () {
      throw new Error("boom");
      yield undefined as never;
    } as unknown as ChatFn;
    expect(await (await hook())(ctx)).toBeUndefined();
  });
});

describe("compaction plugin — /compact command", () => {
  async function cmd() {
    const { compactionPlugin } =
      await import("../src/plugins/bundled/compaction.ts");
    return compactionPlugin.commands!.find((c) => c.name === "/compact")!;
  }

  test("folds on demand and is reversible", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const { projectView, visibleNodes } =
      await import("../src/context/view.ts");
    const s = createSession("/tmp", "m1");
    await seed(s.id, 12, 4000);
    const res = (await cmd()).run("", {
      sessionId: s.id,
      cwd: "/tmp",
      provider,
      chat: summaryChat,
      config: cfg(),
    });
    expect(res.task).toBeTruthy();
    const msg = await res.task!();
    expect(msg).toContain("compacted 9 turn(s)");
    expect(
      visibleNodes(projectView(s.id)).some((n) => n.content.includes(SUMMARY)),
    ).toBe(true);
  });

  test("a keepTurns arg folds a short session the auto default would skip", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const s = createSession("/tmp", "m1");
    await seed(s.id, 4, 4000); // 4 turns < default keep 10, but /compact 2 folds
    const res = (await cmd()).run("2", {
      sessionId: s.id,
      cwd: "/tmp",
      provider,
      chat: summaryChat,
      config: cfg({ compactKeepTurns: 10 }),
    });
    expect(await res.task!()).toContain("compacted 2 turn(s)");
  });

  test("reports why nothing folded when under the keep count", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const s = createSession("/tmp", "m1");
    await seed(s.id, 3, 4000);
    const res = (await cmd()).run("", {
      sessionId: s.id,
      cwd: "/tmp",
      provider,
      chat: summaryChat,
      config: cfg(),
    });
    expect(res.task).toBeUndefined();
    expect(res.output).toContain("nothing to compact");
    expect(res.output).toContain("3 turn(s)");
  });

  test("disabled config short-circuits the command", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const s = createSession("/tmp", "m1");
    await seed(s.id, 12, 4000);
    const res = (await cmd()).run("", {
      sessionId: s.id,
      cwd: "/tmp",
      provider,
      chat: summaryChat,
      config: cfg({ compaction: false }),
    });
    expect(res.output).toContain("disabled");
    expect(res.task).toBeUndefined();
  });
});
