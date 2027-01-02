/**
 * Gateway settings: the validated catalog the web Settings panel renders and
 * the patch parser that maps its field keys onto the daemon's global config.
 *
 * The point of these is that a web write is the SAME write as a TUI
 * `/settings` or a `config.set` from another client — same validation, same
 * file, same rollback on a bad value.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaultConfig } from "../src/core/config.ts";
import { parseSettingsPatch, settingsSnapshot } from "../src/gateway/settings.ts";
import { removeTmp } from "./fixtures/tmp.ts";

let dir: string;
let cfgPath: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fox-gw-settings-"));
  cfgPath = join(dir, "config.toml");
  process.env.FOX_AGENT_HOME = dir;
  process.env.FOX_AGENT_CONFIG = cfgPath;
});

afterEach(async () => {
  const { closeAll } = await import("../src/store/db.ts");
  closeAll();
  delete process.env.FOX_AGENT_HOME;
  delete process.env.FOX_AGENT_CONFIG;
  removeTmp(dir);
});

describe("settings catalog", () => {
  test("renders model, gateway and advanced sections from the live config", () => {
    const cfg = defaultConfig({
      model: "m-1",
      provider: "p-1",
      baseUrl: "https://x/v1",
      apiKey: "secret",
      gateway: { port: 8787, autoStart: false },
      searchLimit: 250,
      diagnostics: false,
    });
    const snap = settingsSnapshot(cfg, cfgPath);
    expect(snap.path).toBe(cfgPath);
    expect(snap.sections.map((s) => s.id)).toEqual(["model", "chat", "gateway", "advanced"]);

    const field = (key: string) =>
      snap.sections.flatMap((s) => s.fields).find((f) => f.key === key)!;
    expect(field("model").value).toBe("m-1");
    expect(field("baseUrl").value).toBe("https://x/v1");
    // the secret is never sent back — only whether one is stored
    expect(field("apiKey").value).toBe("");
    expect(field("apiKey").secretSet).toBe(true);
    expect(field("apiKey").kind).toBe("secret");
    expect(field("gateway.port").kind).toBe("number");
    expect(field("gateway.port").value).toBe(8787);
    expect(field("gateway.port").restart).toBe(true);
    expect(field("gateway.autoStart").kind).toBe("toggle");
    expect(field("searchLimit").value).toBe(250);
    expect(field("diagnostics").value).toBe(false);
    // chat sessions are rooted in one configurable directory
    expect(field("chatCwd").value).toBe("");
    // every advanced field is backed by a real config setting with a default
    const advancedSection = snap.sections.find((s) => s.id === "advanced")!;
    for (const f of advancedSection.fields) {
      expect(f.default).toBeDefined();
      expect(["toggle", "number", "text"]).toContain(f.kind);
    }
  });

  test("a blank API key field means 'leave it alone', never 'clear it'", () => {
    const cfg = defaultConfig({ apiKey: "kept" });
    const parsed = parseSettingsPatch(cfg, { apiKey: "", model: "m-2" });
    expect(parsed.values).toEqual({ model: "m-2" });
    expect(parsed.values).not.toHaveProperty("apiKey");
  });

  test("validates and coerces every patchable field", () => {
    const cfg = defaultConfig();
    const parsed = parseSettingsPatch(cfg, {
      model: "m",
      baseUrl: "https://api.example/v1",
      reasoningEffort: "high",
      searchLimit: 123,
      searchHidden: true,
      "gateway.port": 8900,
      "gateway.autoStart": true,
    });
    expect(parsed.values).toEqual({
      model: "m",
      baseUrl: "https://api.example/v1",
      reasoningEffort: "high",
      searchLimit: 123,
      searchHidden: true,
      gateway: { ...(cfg.gateway ?? {}), port: 8900, autoStart: true },
    });
    expect(parsed.deleteKeys).toEqual([]);

    // an unknown key or a bad value is refused with the field named
    expect(() => parseSettingsPatch(cfg, { nope: 1 })).toThrow(/unknown setting 'nope'/);
    expect(() => parseSettingsPatch(cfg, { searchLimit: "lots" })).toThrow(/searchLimit:/);
    expect(() => parseSettingsPatch(cfg, { reasoningEffort: "extreme" })).toThrow(
      /unknown reasoning effort/,
    );
    expect(() => parseSettingsPatch(cfg, { "gateway.port": 70000 })).toThrow(/port/);
    expect(() => parseSettingsPatch(cfg, { model: "" })).toThrow(/cannot be empty/);
  });

  test("a cleared advanced value deletes the key instead of writing ''", () => {
    const cfg = defaultConfig();
    const parsed = parseSettingsPatch(cfg, { searchLimit: "", reasoningEffort: "" });
    expect(parsed.values).toEqual({});
    expect(parsed.deleteKeys.sort()).toEqual(["reasoningEffort", "searchLimit"]);
  });

  test("the engine writes through the daemon config controller and re-reads", async () => {
    const { GatewayEngine } = await import("../src/gateway/engine.ts");
    const { createDaemonConfig } = await import("../src/owner/config.ts");
    const { mkdirSync, writeFileSync } = await import("node:fs");
    // A real config file so the controller's reload has something to parse.
    writeFileSync(
      cfgPath,
      'model = "m-old"\nbaseUrl = "https://old/v1"\napiKey = "k"\nprovider = "openai-compatible"\n',
    );
    mkdirSync(join(dir, "sessions"), { recursive: true });
    const mcp = { declare: () => {}, close: async () => {} } as unknown as Parameters<
      typeof createDaemonConfig
    >[0]["mcp"];
    const ctl = createDaemonConfig({ configPath: cfgPath, mcp });
    const owner = new (await import("../src/loop/steer.ts")).TurnOwner();
    const bridge = {
      publish: () => {},
      localSubs: new Map(),
      owner,
      enqueueTurn: () => ({ turnId: "t", queued: 0 }),
      attachSessionHost: () => () => {},
      detachSessionHost: () => {},
      abortSession: () => true,
      config: ctl,
      activeTurnCount: () => 0,
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const engine = new GatewayEngine(bridge as any, { push: () => {}, pushClient: () => {} });

    expect(engine.settings().sections[0]!.fields.find((f) => f.key === "model")!.value).toBe(
      "m-old",
    );
    const next = await engine.updateSettings({ model: "m-new", searchLimit: 77 });
    const nextField = (key: string) =>
      next.sections.flatMap((s) => s.fields).find((f) => f.key === key)!;
    expect(nextField("model").value).toBe("m-new");
    expect(nextField("searchLimit").value).toBe(77);
    const text = readFileSync(cfgPath, "utf8");
    expect(text).toContain('model = "m-new"');
    expect(text).toContain("searchLimit = 77");

    // a rejected value throws with the field named, and the file is untouched
    await expect(engine.updateSettings({ searchLimit: "nope" })).rejects.toThrow(/searchLimit/);
    expect(readFileSync(cfgPath, "utf8")).toContain('model = "m-new"');
    ctl.close();
  });

  test("ui.js ships a Settings modal that reads and writes the server catalog", () => {
    const { readFileSync: read } = require("node:fs") as typeof import("node:fs");
    const js = read(join(import.meta.dir, "..", "src", "gateway", "assets", "ui.js.txt"), "utf8");
    const html = read(
      join(import.meta.dir, "..", "src", "gateway", "assets", "ui.html.txt"),
      "utf8",
    );
    expect(html).toContain('id="btnSettings"');
    expect(js).toContain('rpc("settings.get")');
    expect(js).toContain('rpc("settings.set"');
    // a blank secret field must not be sent as an empty replacement key
    expect(js).toContain('if (isSecret && !raw.trim()) continue;');
    // the desktop shell's own section only appears when the preload said so
    expect(js).toContain("window.foxDesktopInfo");
  });
});
