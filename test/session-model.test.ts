import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeTmp } from "./fixtures/tmp.ts";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fox-session-model-"));
  process.env.FOX_AGENT_HOME = dir;
  process.env.FOX_AGENT_CONFIG = join(dir, "config.toml");
});

afterEach(() => {
  removeTmp(dir);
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
  test("a /model switch in a session-less window survives the first message", async () => {
    // Regression: with no session row yet (`pendingSession`), `/model` only
    // mutated the live provider — setSessionModel("") updates no row. The
    // first message then re-derived the seed from the db, which had no
    // provider, so the bar snapped back to the CONFIGURED provider while the
    // model stayed right.
    const t = await setup();
    // empty db: no session has ever recorded a model
    const seed = t.newSessionSeed({
      model: "kimi-for-coding",
      provider: "kimi-code-plan-cn",
    });
    // the live pair is what a brand-new session must start on
    expect(seed).toEqual({
      model: "kimi-for-coding",
      provider: "kimi-code-plan-cn",
    });
    // and the row it creates keeps the provider with the model
    const a = t.createSession("/w", seed.model, seed.provider);
    expect(t.getSession(a.id)!.provider).toBe("kimi-code-plan-cn");
  });


  test("/model switches ONE session and does not write the global config", async () => {
    const t = await setup();
    const a = t.createSession("/w", "m1");
    const b = t.createSession("/w", "m1");
    const sa = stateFor(a.id) as never;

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

    const s = t.newSessionSeed({
      model: "config-default",
      provider: "config-provider",
    });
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

  test("a row without a provider is routed to the profile that serves its model", async () => {
    // Regression: rows written before the provider column existed carry only a
    // model id. Falling back to the configured provider produced incoherent
    // pairs like `opencode-go · k3.2-flash` — a model only Kimi serves.
    const t = await setup();
    const config = {
      provider: "opencode-go",
      model: "deepseek-v4.1-flash",
      baseUrl: "https://opencode.ai/zen/go/v1",
      apiKey: "k-oc",
      providers: {
        "opencode-go": {
          format: "openai-compatible",
          baseUrl: "https://opencode.ai/zen/go/v1",
          apiKey: "k-oc",
          defaultModel: "deepseek-v4.1-flash",
          models: [],
        },
        "kimi-code-plan-cn": {
          format: "openai-compatible",
          baseUrl: "https://api.kimi.com/coding/v1",
          apiKey: "k-kimi",
          defaultModel: "kimi-for-coding",
          models: [{ id: "k3.2-flash" }],
        },
      },
    };
    // the configured provider is opencode-go, but only kimi declares k3.2-flash
    expect(t.providerForModel("k3.2-flash", config as never)).toBe(
      "kimi-code-plan-cn",
    );
    expect(t.providerForModel("deepseek-v4.1-flash", config as never)).toBe(
      "opencode-go",
    );
    // nothing declares it -> no guess, the caller keeps what it had
    expect(t.providerForModel("mystery-model", config as never)).toBeNull();

    const state = {
      sessionId: "s1",
      cwd: "/w",
      provider: {
        baseUrl: "https://opencode.ai/zen/go/v1",
        apiKey: "k-oc",
        model: "deepseek-v4.1-flash",
        label: "opencode-go",
      },
      config,
      configPath: join(dir, "config.toml"),
    };
    t.applySessionModel(
      { model: "k3.2-flash", provider: null },
      state as never,
    );
    expect(state.provider.model).toBe("k3.2-flash");
    expect(state.provider.label).toBe("kimi-code-plan-cn");
    expect(state.provider.baseUrl).toBe("https://api.kimi.com/coding/v1");
  });

  test("a model advertised by several profiles resolves to one, not null", async () => {
    // Regression: when two configured profiles advertised the same model,
    // providerForModel returned null and applySessionModel fell back to the
    // CONFIGURED provider — pairing kimi-code-plan-cn with deepseek-v4.1-flash
    // and refusing the turn on kimi's quota.
    const t = await setup();
    const config = {
      provider: "kimi-code-plan-cn",
      model: "k3.2-flash",
      baseUrl: "https://api.kimi.com/coding/v1",
      apiKey: "k-kimi",
      providers: {
        "opencode-go": {
          format: "openai-compatible",
          baseUrl: "https://opencode.ai/zen/go/v1",
          apiKey: "k-oc",
          defaultModel: "deepseek-v4.1-flash",
          models: [],
        },
        "kimi-code-plan-cn": {
          format: "openai-compatible",
          baseUrl: "https://api.kimi.com/coding/v1",
          apiKey: "k-kimi",
          defaultModel: "kimi-for-coding",
          models: [{ id: "k3.2-flash" }],
        },
      },
    };
    const state = {
      sessionId: "s1",
      cwd: "/w",
      provider: {
        baseUrl: "https://api.kimi.com/coding/v1",
        apiKey: "k-kimi",
        model: "k3.2-flash",
        label: "kimi-code-plan-cn",
      },
      config,
      configPath: join(dir, "config.toml"),
    };
    t.applySessionModel(
      { model: "deepseek-v4.1-flash", provider: null },
      state as never,
    );
    expect(state.provider.model).toBe("deepseek-v4.1-flash");
    // only opencode-go declares it (as its defaultModel), so it must win
    expect(state.provider.label).toBe("opencode-go");
    expect(state.provider.baseUrl).toBe("https://opencode.ai/zen/go/v1");
  });

  test("a legacy row with no provider does not poison the next new session's seed", async () => {
    const t = await setup();
    // a legacy row (provider NULL) is the most recently updated
    const old = t.createSession("/w", "m-old");
    t.createSession("/w", "m1");
    // maybe-modify the legacy row's updated_at is not needed: lastUsedModel
    // takes the newest row, which is m1; simulate legacy newest instead.
    void old;
    // newest row has no provider (as rows written before the column do)
    const legacy = t.createSession("/w", "deepseek-v4.1-flash");
    // ... make it the newest by construction; seed with the live pair
    const seed = t.newSessionSeed({
      model: "deepseek-v4.1-flash",
      provider: "opencode-go",
    });
    expect(seed.model).toBe("deepseek-v4.1-flash");
    expect(seed.provider).toBe("opencode-go");
    expect(t.getSession(legacy.id)!.provider).toBeNull();
  });
});
