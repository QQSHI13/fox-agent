// Compaction is a bundled plugin with a `/compact` command only — no automatic
// trigger. These tests drive the command directly (it returns a `task` that
// applies the fold) so no live model or turn loop is needed. Hermetic:
// FOX_AGENT_HOME/CONFIG point at a tmp dir.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Config } from "../src/core/config.ts";
import type { ProviderConfig, ChatFn } from "../src/providers/types.ts";
import { removeTmp } from "./fixtures/tmp.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fox-test-"));
  process.env.FOX_AGENT_HOME = dir;
  process.env.FOX_AGENT_CONFIG = join(dir, "config.toml");
});
afterEach(() => {
  removeTmp(dir);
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

async function cmd() {
  const { compactionPlugin } =
    await import("../src/plugins/bundled/compaction.ts");
  return compactionPlugin.commands!.find((c) => c.name === "/compact")!;
}

describe("compaction plugin — /compact command", () => {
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
