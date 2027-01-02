// The on-disk layout is a contract: FOX_AGENT_HOME is honored and every session
// gets its own file.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeTmp } from "./fixtures/tmp.ts";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fox-paths-"));
  process.env.FOX_AGENT_HOME = dir;
  // BOTH: loadConfig reads the global config from FOX_AGENT_CONFIG when set,
  // else ~/.config — setting only the home left this suite asserting against
  // the developer's real config (a stray key there flips expect(warnings)).
  // Point it inside the tmp home; never touch the real config (CLAUDE.md).
  process.env.FOX_AGENT_CONFIG = join(dir, "config.toml");
});

afterEach(() => {
  removeTmp(dir);
  delete process.env.FOX_AGENT_HOME;
  delete process.env.FOX_AGENT_CONFIG;
});

describe("paths", () => {
  test("every path derives from FOX_AGENT_HOME, read live", async () => {
    const { agentHome, indexDbPath, sessionDbPath, ptyDir } =
      await import("../src/core/paths.ts");
    expect(agentHome()).toBe(dir);
    expect(indexDbPath()).toBe(join(dir, "index.db"));
    expect(sessionDbPath("abc")).toBe(join(dir, "sessions", "abc.db"));
    expect(ptyDir()).toBe(join(dir, "pty"));

    // read on every call, not captured at import: the store and pty tool both
    // depend on this to follow a FOX_AGENT_HOME that changes between test cases
    const other = join(dir, "elsewhere");
    process.env.FOX_AGENT_HOME = other;
    expect(agentHome()).toBe(other);
    process.env.FOX_AGENT_HOME = dir;
  });

  test("ensureLayout creates sessions/ and pty/", async () => {
    const { ensureLayout } = await import("../src/core/paths.ts");
    ensureLayout();
    expect(existsSync(join(dir, "sessions"))).toBe(true);
    expect(existsSync(join(dir, "pty"))).toBe(true);
  });
});

describe("per-session files", () => {
  test("each session gets its own database file", async () => {
    const { createSession, appendMessage } = await import("../src/store/db.ts");
    const a = createSession("/w", "m1");
    const b = createSession("/w", "m1");
    appendMessage(a.id, {
      parent_id: null,
      role: "user",
      content: "in a",
      tokens: 2,
    });
    appendMessage(b.id, {
      parent_id: null,
      role: "user",
      content: "in b",
      tokens: 2,
    });

    const files = readdirSync(join(dir, "sessions")).filter((f) =>
      f.endsWith(".db"),
    );
    expect(files).toContain(`${a.id}.db`);
    expect(files).toContain(`${b.id}.db`);
    expect(existsSync(join(dir, "index.db"))).toBe(true);
  });

  test("the index lists sessions without needing the session files", async () => {
    const { createSession, listSessions, latestSessionFor, getSession } =
      await import("../src/store/db.ts");
    const s = createSession("/work/here", "m1");
    createSession("/work/elsewhere", "m2");

    expect(listSessions().map((r) => r.id)).toContain(s.id);
    expect(latestSessionFor("/work/here")!.id).toBe(s.id);
    expect(latestSessionFor("/nowhere")).toBeNull();
    expect(getSession(s.id)!.model).toBe("m1");
    expect(getSession("no-such-session")).toBeNull();
  });

  test("more open sessions than the handle cap still all read back", async () => {
    // the LRU closes handles beyond the cap; a closed one must reopen silently
    const { createSession, appendMessage, allMessages } =
      await import("../src/store/db.ts");
    const ids: string[] = [];
    for (let i = 0; i < 12; i++) {
      const s = createSession("/w", "m1");
      appendMessage(s.id, {
        parent_id: null,
        role: "user",
        content: `msg ${i}`,
        tokens: 2,
      });
      ids.push(s.id);
    }
    // the first sessions were evicted long ago
    expect(allMessages(ids[0]!).map((m) => m.content)).toEqual(["msg 0"]);
    expect(allMessages(ids[11]!).map((m) => m.content)).toEqual(["msg 11"]);
  });
});
