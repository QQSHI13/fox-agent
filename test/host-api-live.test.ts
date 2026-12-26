// The plugin host API must not hold boot-time config by value.
//
// `installHostApi` runs once at boot, but `/reload` swaps the config and
// provider. Every read through the published `globalThis.foxHost` — the
// `config`/`provider` properties and the closures behind sessions/turn/commands
// — must see the current values, not the ones captured at install time.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ProviderConfig } from "../src/providers/types.ts";

let home: string;
let work: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "fox-host-api-"));
  work = join(home, "work");
  mkdirSync(work, { recursive: true });
  process.env.FOX_AGENT_HOME = home;
  process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
});

afterEach(async () => {
  (await import("../src/store/db.ts")).closeAll();
  delete process.env.FOX_AGENT_HOME;
  delete process.env.FOX_AGENT_CONFIG;
  delete globalThis.foxHost;
  rmSync(home, { recursive: true, force: true });
});

async function loadCfg(model: string) {
  const { loadConfig } = await import("../src/core/config.ts");
  return loadConfig({ cwd: work, model, apiKey: "sk-test" }, {});
}

function prov(model: string): ProviderConfig {
  return {
    baseUrl: "http://127.0.0.1:1",
    apiKey: "sk-test",
    model,
    provider: "openai-compatible",
    requestTimeoutMs: 0,
  };
}

describe("host api live config", () => {
  test("updateHostApiConfig swaps the config/provider the same api object reads", async () => {
    const { installHostApi, updateHostApiConfig } =
      await import("../src/gateway/host.ts");
    const cfgA = await loadCfg("model-a");
    const cfgB = await loadCfg("model-b");

    const api = installHostApi(cfgA, prov("model-a"));
    expect(globalThis.foxHost).toBe(api);
    expect(api.config.model).toBe("model-a");
    expect(api.provider.model).toBe("model-a");

    updateHostApiConfig(cfgB, prov("model-b"));

    // the SAME object (and the global) now reports the reloaded values
    expect(globalThis.foxHost).toBe(api);
    expect(api.config.model).toBe("model-b");
    expect(api.provider.model).toBe("model-b");
    expect(api.config).toBe(cfgB);
  });

  test("closures read the live provider after a reload", async () => {
    const { installHostApi, updateHostApiConfig } =
      await import("../src/gateway/host.ts");
    const cfgA = await loadCfg("model-a");
    const cfgB = await loadCfg("model-b");

    const api = installHostApi(cfgA, prov("model-a"));
    updateHostApiConfig(cfgB, prov("model-b"));

    // sessions.create stamps the session with the current provider's model
    const { id } = api.sessions.create(work);
    expect(api.sessions.get(id)?.model).toBe("model-b");
  });
});
