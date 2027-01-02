/**
 * Work / Chat modes.
 *
 * A session is either `work` (the full harness) or `chat` (read-only tools).
 * The mode lives on the session row, the gateway lists per mode, and a chat
 * turn is sent with the mutating tools withheld — the same set ACP's
 * `read-only` mode withholds, because the harness has one notion of read-only.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeTmp } from "./fixtures/tmp.ts";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fox-modes-"));
  process.env.FOX_AGENT_HOME = dir;
  process.env.FOX_AGENT_CONFIG = join(dir, "config.toml");
});

afterEach(async () => {
  const { closeAll } = await import("../src/store/db.ts");
  closeAll();
  delete process.env.FOX_AGENT_HOME;
  delete process.env.FOX_AGENT_CONFIG;
  removeTmp(dir);
});

describe("modes", () => {
  test("chat withholds every mutating tool, work withholds none", async () => {
    const { excludeToolsFor, MUTATING_TOOLS } = await import("../src/core/modes.ts");
    expect(excludeToolsFor("work")).toBeUndefined();
    expect(excludeToolsFor("chat")).toEqual(MUTATING_TOOLS);
    // the two escapes from a read-only registry: `repl` can spawn a child and
    // `task` starts a full-registry agent
    expect(MUTATING_TOOLS).toContain("exec");
    expect(MUTATING_TOOLS).toContain("write");
    expect(MUTATING_TOOLS).toContain("repl");
    expect(MUTATING_TOOLS).toContain("task");
    expect(MUTATING_TOOLS).not.toContain("read");
  });

  test("a session stores its mode, lists by it, forks it, and switches", async () => {
    const db = await import("../src/store/db.ts");
    const chat = db.createSession("/w", "m1", null, "chat");
    const work = db.createSession("/w", "m1");
    expect(db.getSession(chat.id)!.mode).toBe("chat");
    expect(db.getSession(work.id)!.mode).toBe("work");
    expect(db.listSessions(0, undefined, 0, "chat").map((s) => s.id)).toEqual([chat.id]);
    expect(db.listSessions(0, undefined, 0, "work").map((s) => s.id)).toEqual([work.id]);
    // no filter: both
    expect(db.listSessions().map((s) => s.id).sort()).toEqual([chat.id, work.id].sort());
    const folder = db.listSessionFolders("chat");
    expect(folder).toHaveLength(1);
    expect(folder[0]!.ids).toEqual([chat.id]);

    const fork = db.forkSession(chat.id)!;
    expect(fork.mode).toBe("chat");

    db.setSessionMode(chat.id, "work");
    expect(db.getSession(chat.id)!.mode).toBe("work");
    expect(db.listSessions(0, undefined, 0, "chat").map((s) => s.id)).toEqual([fork.id]);
  });

  test("chat sessions live in the chat directory, not the caller's cwd", async () => {
    const { GatewayEngine } = await import("../src/gateway/engine.ts");
    const { TurnOwner } = await import("../src/loop/steer.ts");
    const { loadConfig } = await import("../src/core/config.ts");
    const owner = new TurnOwner();
    const cfg = loadConfig();
    const bridge = {
      publish: () => {},
      localSubs: new Map(),
      owner,
      enqueueTurn: () => ({ turnId: "t", queued: 0 }),
      attachSessionHost: () => () => {},
      detachSessionHost: () => {},
      abortSession: () => true,
      config: {
        current: () => ({
          config: { ...cfg },
          provider: { model: "m", baseUrl: "http://x", apiKey: "k" },
        }),
        configFor: () => ({ projectInstructions: "" }),
        reload: async () => {},
      },
      activeTurnCount: () => 0,
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const engine = new GatewayEngine(bridge as any, { push: () => {}, pushClient: () => {} });

    // A chat ignores the cwd the caller asked for and lands in the chat dir.
    const chat = engine.createSession("/somewhere/else", "chat");
    expect(engine.sessionCwd(chat.id)).toBe(join(dir, "chats"));

    // Work keeps the requested directory.
    const work = engine.createSession(dir, "work");
    expect(engine.sessionCwd(work.id)).toBe(dir);
  });

  test("chatCwd is a global-only config key with a dedicated default", async () => {
    const { loadConfig, resolveChatCwd } = await import("../src/core/config.ts");
    const { mkdirSync, writeFileSync } = await import("node:fs");

    // Default: a chat directory inside the agent home.
    expect(resolveChatCwd(loadConfig())).toBe(join(dir, "chats"));

    // Global config sets it.
    writeFileSync(join(dir, "config.toml"), 'chatCwd = "/tmp/my-chats"\n');
    expect(loadConfig().chatCwd).toBe("/tmp/my-chats");

    // A project config cannot redirect every chat on the machine.
    const project = join(dir, "proj");
    mkdirSync(project, { recursive: true });
    writeFileSync(join(dir, "config.toml"), "");
    writeFileSync(join(project, "fox-agent.toml"), 'chatCwd = "/tmp/hijack"\n');
    const loaded = loadConfig({ cwd: project });
    expect(loaded.chatCwd).toBe("");
    expect(loaded.warnings.some((w) => w.includes("chatCwd"))).toBe(true);
  });

  test("gateway engine creates by mode and refuses a switch mid-turn", async () => {
    const { GatewayEngine } = await import("../src/gateway/engine.ts");
    const { TurnOwner } = await import("../src/loop/steer.ts");
    const pushed: Record<string, unknown>[] = [];
    let running = false;
    const owner = new TurnOwner();
    const bridge = {
      publish: () => {},
      localSubs: new Map(),
      owner,
      enqueueTurn: () => ({ turnId: "t", queued: 0 }),
      attachSessionHost: () => () => {},
      detachSessionHost: () => {},
      abortSession: () => true,
      config: {
        current: () => ({
          config: { model: "m", provider: "p", providers: {} },
          provider: { model: "m", baseUrl: "http://x", apiKey: "k" },
        }),
        configFor: () => ({ projectInstructions: "" }),
        reload: async () => {},
      },
      activeTurnCount: () => 0,
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const engine = new GatewayEngine(bridge as any, { push: (_s, m) => pushed.push(m), pushClient: () => {} });

    const created = engine.createSession("/w", "chat");
    expect(engine.sessionInfo(created.id)!.mode).toBe("chat");
    const listed = engine.sessions(50, undefined, 0, "chat");
    expect(listed.map((s) => s.id)).toEqual([created.id]);
    expect(listed[0]!.mode).toBe("chat");

    // switching is allowed when idle, and broadcasts sessions.changed
    expect(engine.changeSessionMode(created.id, "work").mode).toBe("work");
    expect(engine.sessionInfo(created.id)!.mode).toBe("work");
    expect(pushed.some((p) => p.event === "sessions.changed")).toBe(true);

    // a running turn locks the mode: the exclusion is baked into the host and
    // the running turn's turn options
    running = true;
    const turnOwner = owner as unknown as { turnRunning: (id: string) => boolean };
    turnOwner.turnRunning = () => running;
    expect(() => engine.changeSessionMode(created.id, "chat")).toThrow(/running/);
    expect(engine.sessionInfo(created.id)!.mode).toBe("work");
  });

  test("a chat session's turn carries the mutating-tool exclusion and `!cmd` is refused", async () => {
    const { GatewayEngine } = await import("../src/gateway/engine.ts");
    const { TurnOwner } = await import("../src/loop/steer.ts");
    const { MUTATING_TOOLS } = await import("../src/core/modes.ts");
    const { createSession, appendMessage } = await import("../src/store/db.ts");
    const owner = new TurnOwner();
    const enqueued: { sessionId: string; msg?: Record<string, unknown> }[] = [];
    const bridge = {
      publish: () => {},
      localSubs: new Map(),
      owner,
      enqueueTurn: (args: { sessionId: string; msg?: Record<string, unknown> }) => {
        enqueued.push(args);
        return { turnId: "t", queued: 0 };
      },
      attachSessionHost: () => () => {},
      detachSessionHost: () => {},
      abortSession: () => true,
      config: {
        current: () => ({
          config: { model: "m", provider: "p", providers: {} },
          provider: { model: "m", baseUrl: "http://x", apiKey: "k" },
        }),
        configFor: () => ({ projectInstructions: "" }),
        reload: async () => {},
      },
      activeTurnCount: () => 0,
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const engine = new GatewayEngine(bridge as any, { push: () => {}, pushClient: () => {} });

    const chat = createSession("/w", "m", null, "chat");
    const work = createSession("/w", "m", null, "work");
    // keep the sessions non-empty so the transcript is not the issue
    appendMessage(chat.id, { parent_id: null, role: "user", content: "hi", tokens: 1 });
    appendMessage(work.id, { parent_id: null, role: "user", content: "hi", tokens: 1 });

    // `!echo` in chat mode is refused outright — not started as a shell
    const shell = engine.sendMessage({ sessionId: chat.id, text: "!echo hi" });
    expect(shell.ok).toBe(false);
    expect(String(shell.error)).toMatch(/chat mode is read-only/);
    expect(enqueued).toHaveLength(0);

    // a plain message enqueues a turn whose payload withholds the mutating tools
    engine.sendMessage({ sessionId: chat.id, text: "what is a tokio task" });
    expect(enqueued).toHaveLength(1);
    expect(enqueued[0]!.msg?.excludeTools).toEqual(MUTATING_TOOLS);

    // the same message in work mode carries no exclusion at all
    engine.sendMessage({ sessionId: work.id, text: "fix the test" });
    expect(enqueued).toHaveLength(2);
    expect(enqueued[1]!.msg?.excludeTools).toBeUndefined();
  });
});
