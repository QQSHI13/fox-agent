import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { StreamEvent } from "../src/providers/types.ts";
import { removeTmp } from "./fixtures/tmp.ts";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fox-continue-"));
  process.env.FOX_AGENT_HOME = dir;
  process.env.FOX_AGENT_CONFIG = join(dir, "config.toml");
});

afterEach(() => {
  removeTmp(dir);
  delete process.env.FOX_AGENT_HOME;
  delete process.env.FOX_AGENT_CONFIG;
});

const cfg = () => ({
  baseUrl: "http://localhost:9",
  apiKey: "test",
  model: "test-model",
});

/** A scripted provider; every call's message list is kept for assertions. */
function mockChat(scripts: StreamEvent[][] | ((n: number) => StreamEvent[])) {
  const calls: { messages: any[] }[] = [];
  let n = 0;
  const fn = async function* (
    _cfg: any,
    messages: any,
  ): AsyncGenerator<StreamEvent> {
    calls.push({ messages: structuredClone(messages) });
    const script = typeof scripts === "function" ? scripts(n) : scripts[n];
    if (!script) throw new Error("mock exhausted");
    n++;
    for (const ev of script) yield ev;
  };
  return { fn, calls };
}

const textDone = (t: string): StreamEvent[] => [
  { type: "text", delta: t },
  { type: "done", reason: "stop" },
];

async function setup() {
  const db = await import("../src/store/db.ts");
  const turn = await import("../src/loop/turn.ts");
  const cont = await import("../src/loop/continue.ts");
  const cmds = await import("../src/commands.ts");
  return {
    ...db,
    ...cont,
    ...cmds,
    runTurnCore: turn.runTurnCore,
  };
}

describe("planContinue", () => {
  test("after a normal reply, continues from that reply with no drop and no prefill", async () => {
    const t = await setup();
    const s = t.createSession("/w", "m1");
    const asst = t.appendMessage(s.id, {
      parent_id: null,
      role: "assistant",
      content: "the answer",
      tokens: 3,
    });
    const plan = t.planContinue(s.id)!;
    expect(plan.parentId).toBe(asst.id);
    expect(plan.drop).toEqual([]);
    expect(plan.prefill).toBeUndefined();
  });

  test("after a tool result, continues from the tool result", async () => {
    const t = await setup();
    const s = t.createSession("/w", "m1");
    t.appendMessage(s.id, {
      parent_id: null,
      role: "user",
      content: "go",
      tokens: 1,
    });
    const asst = t.appendMessage(s.id, {
      parent_id: null,
      role: "assistant",
      content: "",
      tool_calls: JSON.stringify([{ id: "c1", name: "exec", arguments: "{}" }]),
      tokens: 1,
    });
    const tool = t.appendMessage(s.id, {
      parent_id: asst.id,
      role: "tool",
      content: "output",
      tool_call_id: "c1",
      tokens: 2,
    });
    const plan = t.planContinue(s.id)!;
    expect(plan.parentId).toBe(tool.id);
    expect(plan.drop).toEqual([]);
  });

  test("a think followed by a blank assistant drops the blank row and prefills the reasoning", async () => {
    const t = await setup();
    const s = t.createSession("/w", "m1");
    const user = t.appendMessage(s.id, {
      parent_id: null,
      role: "user",
      content: "think hard",
      tokens: 2,
    });
    t.appendMessage(s.id, {
      parent_id: null,
      role: "think",
      content: "let me reason about it",
      tokens: 5,
    });
    const blank = t.appendMessage(s.id, {
      parent_id: null,
      role: "assistant",
      content: "",
      tokens: 0,
    });
    const plan = t.planContinue(s.id)!;
    expect(plan.drop).toEqual([blank.seq]);
    expect(plan.prefill).toBe("let me reason about it");
    // the chain hangs off the last message the provider actually SAW: think
    // rows are storage-only, so that is the user message before it — never the
    // dropped blank row
    expect(plan.parentId).toBe(user.id);
  });

  test("an empty session has nothing to continue", async () => {
    const t = await setup();
    const s = t.createSession("/w", "m1");
    expect(t.planContinue(s.id)).toBeNull();
  });
});

describe("continuation turn", () => {
  test("appends no user row and sends the prefill as the last assistant message", async () => {
    const t = await setup();
    const s = t.createSession("/w", "m1");
    const user = t.appendMessage(s.id, {
      parent_id: null,
      role: "user",
      content: "think hard",
      tokens: 2,
    });
    t.appendMessage(s.id, {
      parent_id: null,
      role: "think",
      content: "half a thought",
      tokens: 4,
    });
    const blank = t.appendMessage(s.id, {
      parent_id: null,
      role: "assistant",
      content: "",
      tokens: 0,
    });
    // the command's own drop, as `/continue` would apply it
    t.applyViewOps(
      s.id,
      [{ kind: "delete", ids: [blank.seq] }],
      "/continue: dropped the empty reply",
    );
    const mock = mockChat([textDone("carrying on")]);
    const events: any[] = [];
    for await (const ev of t.runTurnCore(s.id, cfg(), "", undefined, {
      chat: mock.fn as any,
      quiet: true,
      continuationParentId: user.id,
      prefill: "half a thought",
    }))
      events.push(ev);
    // no user event, no new user row — the history is as it stood
    expect(events.some((e) => e.type === "user")).toBe(false);
    const msgs = t.allMessages(s.id);
    expect(msgs.filter((m: any) => m.role === "user")).toHaveLength(1);
    // the blank assistant row is hidden from the view but still stored
    const { projectView } = await import("../src/context/view.ts");
    const visible = projectView(s.id).filter((n) => !n.deleted);
    expect(visible.some((n) => n.msg.seq === blank.seq)).toBe(false);
    // the request: history, runtime tail (user), the assistant prefill, then
    // the short follow-up that keeps the request well-formed on every
    // provider (ending on an assistant turn is Anthropic-only)
    const sent = mock.calls[0]!.messages as any[];
    expect(sent.at(-2)).toEqual({
      role: "assistant",
      content: "half a thought",
    });
    expect(sent.at(-1)!.role).toBe("user");
    expect(sent.at(-1)!.content).toContain("continue from where you stopped");
    expect(sent.at(-3)!.role).toBe("user"); // the runtime header
  });

  test("a continuation without a prefill still appends no user row", async () => {
    const t = await setup();
    const s = t.createSession("/w", "m1");
    t.appendMessage(s.id, {
      parent_id: null,
      role: "user",
      content: "go",
      tokens: 1,
    });
    const reply = t.appendMessage(s.id, {
      parent_id: null,
      role: "assistant",
      content: "partial answer",
      tokens: 3,
    });
    const mock = mockChat([textDone("more")]);
    for await (const _ev of t.runTurnCore(s.id, cfg(), "", undefined, {
      chat: mock.fn as any,
      quiet: true,
      continuationParentId: reply.id,
    })) {
      /* drain */
    }
    const msgs = t.allMessages(s.id);
    expect(msgs.filter((m: any) => m.role === "user")).toHaveLength(1);
    expect(msgs.at(-1)?.parent_id).toBe(reply.id);
  });
});

describe("/continue command", () => {
  test("returns a continuation with the prefill and drops the blank reply", async () => {
    const t = await setup();
    const s = t.createSession("/w", "m1");
    const user = t.appendMessage(s.id, {
      parent_id: null,
      role: "user",
      content: "think",
      tokens: 1,
    });
    t.appendMessage(s.id, {
      parent_id: null,
      role: "think",
      content: "reasoning",
      tokens: 3,
    });
    const blank = t.appendMessage(s.id, {
      parent_id: null,
      role: "assistant",
      content: "",
      tokens: 0,
    });
    const state = { sessionId: s.id, cwd: "/w", provider: cfg() };
    const res = t.runSlashCommand("/continue", state as never)!;
    expect(res.handled).toBe(true);
    expect(res.continueTurn).toEqual({
      parentId: user.id,
      prefill: "reasoning",
    });
    expect(res.storeChanged).toBe(true);
    // the drop is a view op: /undo brings the blank row back
    const { projectView } = await import("../src/context/view.ts");
    expect(
      projectView(s.id)
        .filter((n) => !n.deleted)
        .some((n) => n.msg.seq === blank.seq),
    ).toBe(false);
    const undone = t.undoOp(s.id);
    expect(undone).toBeTruthy();
  });

  test("an empty session still continues, with no parent", async () => {
    const t = await setup();
    const s = t.createSession("/w", "m1");
    const state = { sessionId: s.id, cwd: "/w", provider: cfg() };
    const res = t.runSlashCommand("/continue", state as never)!;
    // no refusal line: the host runs a turn like for any other continuation
    expect(res.output).toBeUndefined();
    expect(res.continueTurn).toEqual({ parentId: "" });
  });

  test("is registered in the command table and help", async () => {
    const t = await setup();
    expect(t.findCommand("/continue")?.name).toBe("/continue");
    expect(t.helpText()).toContain("/continue");
  });
});
