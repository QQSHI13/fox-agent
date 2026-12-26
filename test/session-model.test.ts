import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fox-session-model-"));
  process.env.FOX_AGENT_HOME = dir;
  process.env.FOX_AGENT_CONFIG = join(dir, "config.toml");
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  delete process.env.FOX_AGENT_HOME;
  delete process.env.FOX_AGENT_CONFIG;
});

async function setup() {
  const db = await import("../src/store/db.ts");
  const cmds = await import("../src/commands.ts");
  return { ...db, ...cmds };
}

function stateFor(
  sessionId: string,
  over: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    sessionId,
    cwd: "/w",
    provider: { baseUrl: "http://x", apiKey: "k", model: "m1" },
    configPath: join(dir, "config.toml"),
    ...over,
  };
}

describe("per-session model", () => {
  test("/model switches ONE session and does not write the global config", async () => {
    const t = await setup();
    const a = t.createSession("/w", "m1");
    const b = t.createSession("/w", "m1");
    const sa = stateFor(a.id) as never;
    const sb = stateFor(b.id) as never;

    const res = t.runSlashCommand("/model m2", sa)!;
    expect(res.output).toContain("m2");

    expect(t.getSession(a.id)!.model).toBe("m2");
    expect(t.getSession(b.id)!.model).toBe("m1"); // untouched
    // nothing was persisted to the global config
    expect(() => readFileSync(join(dir, "config.toml"), "utf8")).toThrow();
  });

  test("a new session starts from the last model used in ANY session", async () => {
    const t = await setup();
    const a = t.createSession("/w", "m1");
    const sa = stateFor(a.id) as never;
    t.runSlashCommand("/model m-last", sa)!;

    const s = t.newSessionSeed("config-default");
    expect(s.model).toBe("m-last");

    const created = t.runSlashCommand("/new", sa)!;
    expect(t.getSession(created.newSessionId!)!.model).toBe("m-last");
  });

  test("switching to a session restores its own model and provider", async () => {
    const t = await setup();
    const a = t.createSession("/w", "m1");
    const b = t.createSession("/w", "m2", "ds");
    const config = {
      provider: "openai-compatible",
      model: "m1",
      baseUrl: "http://base",
      apiKey: "k",
      providers: {
        ds: {
          format: "openai-compatible",
          baseUrl: "https://api.deepseek.com/v1",
          apiKey: "sk-ds",
          defaultModel: "m2",
          models: [],
        },
      },
    };
    const state = {
      sessionId: a.id,
      cwd: "/w",
      provider: { baseUrl: "http://base", apiKey: "k", model: "m1" },
      config,
      configPath: join(dir, "config.toml"),
    };

    t.applySessionModel(t.getSession(b.id)!, state as never);
    expect(state.provider.model).toBe("m2");
    expect(state.provider.baseUrl).toBe("https://api.deepseek.com/v1");

    t.applySessionModel(t.getSession(a.id)!, state as never);
    expect(state.provider.model).toBe("m1");
    expect(state.provider.baseUrl).toBe("http://base");
  });
});
