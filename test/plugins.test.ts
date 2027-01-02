// The Plugin API: loader, global-only config rule, tool merging, and the three
// hook points.
//
// Split by what each part can actually prove:
//   - the loader and the config rule are unit-testable against real files on disk
//   - the hooks need a real turn, so those tests drive `runTurnCore` with a
//     scripted ChatFn — the same seam every other loop test uses
//   - `afterTool`'s placement is checked against the *database*, not the event
//     stream, because the whole point of running it before `appendMessage` is that
//     the stored copy is the patched one
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { AgentEvent } from "../src/core/events.ts";
import type { ChatFn, ProviderConfig } from "../src/providers/types.ts";
import type { TurnOptions } from "../src/loop/turn.ts";
import {
  APPENDED_SYSTEM,
  AFTER_TOOL_PREFIX,
  PING_OUTPUT,
} from "./fixtures/plugin-ok.ts";
import { removeTmp } from "./fixtures/tmp.ts";

const FIX_OK = join(import.meta.dir, "fixtures", "plugin-ok.ts");
const FIX_THROWS = join(import.meta.dir, "fixtures", "plugin-throws.ts");
const FIX_INVALID = join(import.meta.dir, "fixtures", "plugin-invalid.ts");
const FIX_SDK_IMPORT = join(
  import.meta.dir,
  "fixtures",
  "plugin-sdk-import.ts",
);

let home: string;
let work: string;

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), "fox-plugins-"));
  work = join(home, "work");
  mkdirSync(work, { recursive: true });
  process.env.FOX_AGENT_HOME = home;
  // hermetic config too: without this, loadConfig reads the developer's real
  // global toml — its [mcpServers] entries (npx spawns) got loaded by every
  // buildRegistry test and blew the 5s test timeout when npm was slow
  process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
  process.env.FOX_AGENT_PLUGIN_LOG = home;
  // the loader caches on the path list, and these tests deliberately reuse paths
  // with different expectations, so a stale cache would make them order-dependent
  (await import("../src/plugins/load.ts")).resetPlugins();
});

afterEach(async () => {
  // The MCP client's pool cache is module-level and outlives this FILE: a slot
  // dialled by a plugin-pack test ("packed") stayed in it and showed up in the
  // next file's `mcpStatus()`. Clear it here, exactly as mcp.test.ts does.
  await (await import("../src/mcp/client.ts")).closeMcp();
  (await import("../src/store/db.ts")).closeAll();
  delete process.env.FOX_AGENT_PLUGIN_LOG;
  delete process.env.FOX_AGENT_CONFIG;
  removeTmp(home);
});

/** What the fixture's hooks recorded, one line per firing. */
function hookLog(): string[] {
  try {
    return readFileSync(join(home, "hooks.log"), "utf8")
      .trim()
      .split("\n")
      .filter(Boolean);
  } catch {
    return [];
  }
}

function provider(): ProviderConfig {
  return {
    baseUrl: "http://127.0.0.1:1",
    apiKey: "sk-test",
    model: "test-model",
    provider: "openai-compatible",
    requestTimeoutMs: 0,
  };
}

/**
 * A ChatFn that replays scripted steps. Each step is either plain text or one
 * tool call; the last step must be text or the loop would never finish.
 */
function scripted(
  steps: ({ text: string } | { tool: string; args?: unknown })[],
): { chat: ChatFn; seen: () => number } {
  let n = 0;
  const chat: ChatFn = async function* (_cfg, messages) {
    const step = steps[Math.min(n, steps.length - 1)];
    n++;
    // captured so a test can assert on the system prompt the hook patched
    lastMessages = messages.map((m) => ({ ...m }));
    if ("tool" in step) {
      yield {
        type: "tool_call",
        call: {
          id: `call_${n}`,
          name: step.tool,
          arguments: JSON.stringify(step.args ?? {}),
        },
      };
      yield { type: "done", reason: "tool_calls" };
    } else {
      yield { type: "text", delta: step.text };
      yield { type: "done", reason: "stop" };
    }
  };
  return { chat, seen: () => n };
}

let lastMessages: { role: string; content: string }[] = [];

/** Run a turn, optionally in an existing session so a second turn can reuse it. */
async function runTurn(
  prompt: string,
  opts: TurnOptions & { sessionId?: string },
): Promise<AgentEvent[]> {
  const { runTurnCore } = await import("../src/loop/turn.ts");
  const { createSession } = await import("../src/store/db.ts");
  const sessionId = opts.sessionId ?? createSession(work, "test-model").id;
  const events: AgentEvent[] = [];
  for await (const ev of runTurnCore(
    sessionId,
    provider(),
    prompt,
    undefined,
    opts,
  ))
    events.push(ev);
  return events;
}

/** A config with `plugins` set, without going through a TOML file. */
async function cfgWith(plugins: string[]) {
  const { loadConfig } = await import("../src/core/config.ts");
  const cfg = loadConfig(
    { cwd: work, model: "test-model", apiKey: "sk-test" },
    {},
  );
  cfg.plugins = plugins;
  cfg.diagnostics = false; // no tsserver spawn for a plugin test
  return cfg;
}

describe("plugin loader", () => {
  test("loads a plugin module and exposes its tools, hooks and providers", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const { plugins, warnings } = await loadPlugins([FIX_OK]);

    expect(warnings).toEqual([]);
    expect(plugins).toHaveLength(1);
    expect(plugins[0].name).toBe("fixture");
    // `tools` is now list-or-function; a fixture that supplies a list gets a list
    const listed = plugins[0].tools;
    expect(Array.isArray(listed)).toBe(true);
    expect((listed as { def: { name: string } }[])[0].def.name).toBe("ping");
    expect(typeof plugins[0].hooks?.beforeLLMCall).toBe("function");
    expect(Object.keys(plugins[0].providers ?? {})).toEqual(["fixture-echo"]);
  });

  test("a plugin that throws at import becomes a warning, not a throw", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    // the assertion is as much that this call *returns* as what it returns: a
    // rejected promise here would abort fox-agent before the first turn
    const { plugins, warnings } = await loadPlugins([FIX_THROWS]);
    expect(plugins).toEqual([]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("failed to load");
    expect(warnings[0]).toContain("deliberate import-time failure");
  });

  test("one broken plugin does not cost the working ones", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const { plugins, warnings } = await loadPlugins([FIX_THROWS, FIX_OK]);
    // same property mcpTools has for servers: a typo in one entry must not
    // silently disable every other plugin the user configured
    expect(plugins.map((p) => p.name)).toEqual(["fixture"]);
    expect(warnings).toHaveLength(1);
  });

  test("a module that imports cleanly but is not a plugin is rejected by shape", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const { plugins, warnings } = await loadPlugins([FIX_INVALID]);
    expect(plugins).toEqual([]);
    expect(warnings[0]).toContain("invalid");
    // names the missing field, so the author can fix it without reading fox-agent's source
    expect(warnings[0]).toContain("name");
  });

  test("a nonexistent path warns and names the path the user wrote", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const missing = join(home, "no-such-plugin.ts");
    const { plugins, warnings } = await loadPlugins([missing]);
    expect(plugins).toEqual([]);
    expect(warnings[0]).toContain(missing);
    expect(warnings[0]).toContain("missing manifest");
  });

  test("the same path list is cached, so module state survives across turns", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const a = await loadPlugins([FIX_OK]);
    const b = await loadPlugins([FIX_OK]);
    // the identical array, not just equal contents: a plugin holding state in
    // module scope must not be re-imported between the repeated buildRegistry
    // calls a long session makes
    expect(b.plugins).toBe(a.plugins);
    expect(b.plugins[0]).toBe(a.plugins[0]);
  });

  test("two spellings of the same plugin fail composition closed", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    // same file by two spellings — a relative path and an absolute one. Both
    // resolve to the same static manifest id, so composition must reject the
    // graph rather than load the plugin once and hope.
    const rel = `./${join("test", "fixtures", "plugin-ok.ts")}`;
    const { plugins, warnings } = await loadPlugins(
      [FIX_OK, rel],
      join(import.meta.dir, ".."),
    );
    expect(plugins).toEqual([]);
    expect(warnings.join("\n")).toContain("duplicate plugin id 'fixture'");
  });

  test("a plugin without a manifest is skipped before its code is imported", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const entry = join(home, "no-manifest.ts");
    const marker = join(home, "imported.marker");
    writeFileSync(
      entry,
      `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(marker)}, "yes"); export default { name: "no-manifest" };\n`,
    );

    const { plugins, warnings } = await loadPlugins([entry]);
    expect(plugins).toEqual([]);
    expect(existsSync(marker)).toBe(false);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("missing manifest");
    expect(warnings[0]).toContain("no-manifest.plugin.json");
  });

  test("invalid manifest JSON is skipped before plugin code is imported", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const entry = join(home, "bad-json.ts");
    const marker = join(home, "bad-json.marker");
    writeFileSync(
      entry,
      `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(marker)}, "yes"); export default { name: "bad-json" };\n`,
    );
    writeFileSync(join(home, "bad-json.plugin.json"), "{ not json");

    const { plugins, warnings } = await loadPlugins([entry]);
    expect(plugins).toEqual([]);
    expect(existsSync(marker)).toBe(false);
    expect(warnings[0]).toContain("invalid manifest JSON");
  });

  test("a runtime plugin name must match its manifest id", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const entry = join(home, "mismatch.ts");
    writeFileSync(entry, `export default { name: "actual-name" };\n`);
    writeFileSync(
      join(home, "mismatch.plugin.json"),
      JSON.stringify({
        id: "declared-id",
        version: "1.0.0",
        entry: "mismatch.ts",
        permissions: [],
        contributes: {},
      }),
    );

    const { plugins, warnings } = await loadPlugins([entry]);
    expect(plugins).toEqual([]);
    expect(warnings[0]).toContain(
      "manifest id 'declared-id' does not match plugin name 'actual-name'",
    );
  });

  test("manifest parse warnings name the plugin", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const entry = join(home, "warn-plugin.ts");
    writeFileSync(entry, `export default { name: "warn-plugin" };\n`);
    writeFileSync(
      join(home, "warn-plugin.plugin.json"),
      JSON.stringify({
        id: "warn-plugin",
        version: "1.0.0",
        entry: "warn-plugin.ts",
        futureField: true,
        permissions: [],
        contributes: {},
      }),
    );

    const { plugins, warnings } = await loadPlugins([entry]);
    expect(plugins.map((p) => p.name)).toEqual(["warn-plugin"]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(`plugin '${entry}'`);
    expect(warnings[0]).toContain("unknown manifest field 'futureField'");
  });

  test("~ in a path expands to the home directory", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    // it must not resolve to a literal directory named "~", which is what a bare
    // dynamic import would do — the message proves which path was attempted
    const { warnings } = await loadPlugins(["~/definitely-not-here.ts"]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).not.toContain("/~/");
  });

  test("a plugin that value-imports fox-agent/sdk loads even with no node_modules beside it", async () => {
    // The shipped binary ships no `node_modules`, and a plugin is one file a
    // user dropped in their home directory. `import { ok } from "fox-agent/sdk"`
    // therefore resolved nothing — and it failed ONLY in the packaged product,
    // because in a repo checkout the bare specifier resolves off the repo's OWN
    // package self-reference (package.json `exports`), so a test that loaded the
    // fixture in place would pass without ever touching the fallback. Hence the
    // copy out to `home` (a tmpdir): that is the only arrangement that
    // reproduces what a user actually has.
    //
    // Asserted on the tool actually RUNNING, not just on the module importing:
    // a shim that resolves but exports undefined would pass a load-only check
    // and then throw inside the first turn.
    const { loadPlugins } = await import("../src/plugins/load.ts");
    // the fixture's type-import path is repo-relative, so rewrite it to the
    // absolute source location as it is copied out
    const source = readFileSync(FIX_SDK_IMPORT, "utf8").replace(
      "../../src/plugins/types.ts",
      join(import.meta.dir, "..", "src", "plugins", "types.ts"),
    );
    const isolated = join(home, "isolated-plugin.ts");
    writeFileSync(isolated, source);
    writeFileSync(
      join(home, "isolated-plugin.plugin.json"),
      JSON.stringify({
        id: "sdk-importer",
        version: "1.0.0",
        entry: "isolated-plugin.ts",
        permissions: [],
        contributes: { tools: ["sdk_ping"] },
      }),
    );
    // prove the arrangement really is unresolvable first — otherwise the test
    // silently reverts to passing through the self-reference path
    await expect(import(pathToFileURL(isolated).href)).rejects.toThrow(
      /fox-agent/,
    );

    const { plugins, warnings } = await loadPlugins([isolated]);
    expect(warnings).toEqual([]);
    expect(plugins).toHaveLength(1);
    const tool = (
      plugins[0].tools as {
        def: { name: string };
        run: (a: unknown, c: unknown) => Promise<unknown>;
      }[]
    )[0];
    expect(tool?.def.name).toBe("sdk_ping");
    const res = (await tool!.run({}, {} as never)) as
      { ok: boolean; output: string } | string;
    // a tool may legally return a bare string; narrow so the assertion is about
    // the SDK's ok() shape rather than an unchecked cast
    if (typeof res === "string")
      throw new Error(`expected a ToolResult, got ${res}`);
    expect(res.ok).toBe(true);
    expect(res.output).toBe("pong via sdk");
  });

  /**
   * A plugin file plus the static manifest beside it, both named after `id`.
   * Returns the entry path, which is what a config would list.
   */
  function writeTmpPlugin(
    id: string,
    dependencies: string[] = [],
    tools: string[] = [],
  ): string {
    const entry = join(home, `${id}.ts`);
    writeFileSync(entry, `export default { name: ${JSON.stringify(id)} };\n`);
    writeFileSync(
      join(home, `${id}.plugin.json`),
      JSON.stringify({
        id,
        version: "1.0.0",
        entry: `${id}.ts`,
        permissions: [],
        contributes: { tools },
        ...(dependencies.length ? { dependencies } : {}),
      }),
    );
    return entry;
  }

  test("dependency order controls import order", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    // dep-a depends on dep-b, and is also FIRST in config order and in
    // alphabetical order: only dependency order puts dep-b ahead of it
    const consumer = writeTmpPlugin("dep-a", ["dep-b"]);
    const core = writeTmpPlugin("dep-b");

    const { plugins, warnings, files } = await loadPlugins([consumer, core]);
    expect(warnings).toEqual([]);
    // plugins are pushed as they are imported, so this is the import order
    expect(plugins.map((p) => p.name)).toEqual(["dep-b", "dep-a"]);
    expect(files.map((f) => f.manifest?.id).sort()).toEqual(["dep-a", "dep-b"]);
  });

  // Manifest reads start together (Promise.all), so this pins the observable
  // consequences of that: files, warnings and loaded plugins still follow
  // config order even when an early read finishes after a later one.
  test("concurrent manifest reads keep file, warning and load order stable", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const first = writeTmpPlugin("order-a");
    const missingManifest = join(home, "order-missing.ts");
    writeFileSync(
      missingManifest,
      `export default { name: "order-missing" };\n`,
    );
    const badManifest = join(home, "order-bad.ts");
    writeFileSync(badManifest, `export default { name: "order-bad" };\n`);
    writeFileSync(join(home, "order-bad.plugin.json"), "{ not json");
    const last = writeTmpPlugin("order-b");

    const { plugins, warnings, files } = await loadPlugins([
      first,
      missingManifest,
      badManifest,
      last,
    ]);

    expect(files.map((f) => f.path)).toEqual([
      first,
      missingManifest,
      badManifest,
      last,
    ]);
    expect(warnings).toEqual([
      `plugin '${missingManifest}' skipped: missing manifest '${join(home, "order-missing.plugin.json")}'`,
      `plugin '${badManifest}' skipped: invalid manifest JSON in '${join(home, "order-bad.plugin.json")}'`,
    ]);
    // only the two valid manifests load, in config order
    expect(plugins.map((p) => p.name)).toEqual(["order-a", "order-b"]);
  });

  test("duplicate contribution IDs fail closed for the whole configured set", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const one = writeTmpPlugin("dup-one", [], ["same-tool"]);
    const two = writeTmpPlugin("dup-two", [], ["same-tool"]);

    const { plugins, warnings } = await loadPlugins([one, two]);
    // nothing loads: guessing which half of a bad graph was safe is worse than
    // starting with neither plugin
    expect(plugins).toEqual([]);
    expect(
      warnings.some((w) =>
        w.includes("duplicate contribution 'tools:same-tool'"),
      ),
    ).toBe(true);
  });

  test("dependency cycles fail closed with a clear warning", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const a = writeTmpPlugin("cycle-a", ["cycle-b"]);
    const b = writeTmpPlugin("cycle-b", ["cycle-a"]);

    const { plugins, warnings } = await loadPlugins([a, b]);
    expect(plugins).toEqual([]);
    expect(warnings.some((w) => w.includes("dependency cycle"))).toBe(true);
  });

  test("an unknown dependency fails composition and loads no external plugins", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const needsGhost = writeTmpPlugin("needs-ghost", ["ghost"]);
    const standalone = writeTmpPlugin("standalone");

    const { plugins, warnings, files } = await loadPlugins([
      needsGhost,
      standalone,
    ]);
    expect(plugins).toEqual([]);
    expect(
      warnings.some(
        (w) =>
          w.includes("plugin composition failed") &&
          w.includes("unknown dependency 'ghost'"),
      ),
    ).toBe(true);
    // every configured file carries the reason the user saw, not a shorthand
    expect(
      files.every((f) => f.skipReason?.startsWith("plugin composition failed")),
    ).toBe(true);
  });

  /** A directory-form plugin: `plugin.json` plus the module its entry names. */
  function writeDirPlugin(
    dir: string,
    manifest: Record<string, unknown>,
    files: Record<string, string> = {},
  ): string {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "plugin.json"), JSON.stringify(manifest));
    for (const [name, body] of Object.entries(files))
      writeFileSync(join(dir, name), body);
    return dir;
  }

  test("a directory entry imports the path named by manifest.entry", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const dir = writeDirPlugin(
      join(home, "plugin-dir"),
      {
        id: "dir-plugin",
        version: "1.0.0",
        entry: "index.ts",
        permissions: [],
        contributes: {},
      },
      { "index.ts": `export default { name: "dir-plugin" };\n` },
    );

    const { plugins, warnings } = await loadPlugins([dir]);
    expect(warnings).toEqual([]);
    expect(plugins.map((p) => p.name)).toEqual(["dir-plugin"]);
  });

  test("a directory manifest entry escaping the plugin directory is rejected before import", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const marker = join(home, "outside.marker");
    writeFileSync(
      join(home, "outside.ts"),
      `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(marker)}, "yes"); export default { name: "outside" };\n`,
    );
    const dir = writeDirPlugin(join(home, "escape-dir"), {
      id: "escape",
      version: "1.0.0",
      entry: "../outside.ts",
      permissions: [],
      contributes: {},
    });

    const { plugins, warnings, files } = await loadPlugins([dir]);
    expect(plugins).toEqual([]);
    expect(existsSync(marker)).toBe(false);
    expect(warnings[0]).toContain("../outside.ts");
    expect(files[0].skipReason).toBe(warnings[0]);
  });

  test("a directory manifest entry resolving to a directory is rejected before import", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const dir = writeDirPlugin(join(home, "nested-dir"), {
      id: "nested",
      version: "1.0.0",
      entry: "subdir",
      permissions: [],
      contributes: {},
    });
    mkdirSync(join(dir, "subdir"));

    const { plugins, warnings } = await loadPlugins([dir]);
    expect(plugins).toEqual([]);
    expect(warnings[0]).toContain("subdir");
    expect(warnings[0]).toContain("does not name a plugin module");
  });

  test("a directory without plugin.json reports the missing-manifest warning", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const dir = join(home, "no-manifest-dir");
    mkdirSync(dir, { recursive: true });

    const { warnings, files } = await loadPlugins([dir]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toBe(
      `plugin '${dir}' skipped: missing manifest '${join(dir, "plugin.json")}'`,
    );
    // the inventory shows the reason the user saw, not just "missing manifest"
    expect(files[0].skipReason).toBe(warnings[0]);
  });

  test("a file entry imports the configured file path, not manifest.entry", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const entry = join(home, "file-entry.ts");
    writeFileSync(entry, `export default { name: "file-entry" };\n`);
    writeFileSync(
      join(home, "file-entry.plugin.json"),
      JSON.stringify({
        id: "file-entry",
        version: "1.0.0",
        entry: "elsewhere.ts",
        permissions: [],
        contributes: {},
      }),
    );

    const { plugins, warnings } = await loadPlugins([entry]);
    expect(warnings).toEqual([]);
    expect(plugins.map((p) => p.name)).toEqual(["file-entry"]);
  });

  test("skipReason is the full warning for an import failure", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const { warnings, files } = await loadPlugins([FIX_THROWS]);
    expect(files[0].skipReason).toBe(warnings[0]);
  });

  test("a manifestOnly plugin is inventory metadata, not a failed load", async () => {
    const dir = writeDirPlugin(join(home, "meta-dir"), {
      id: "meta-only",
      version: "0.1.0",
      manifestOnly: true,
      permissions: [],
      contributes: {},
    });

    const { pluginInventory } = await import("../src/commands.ts");
    const cfg = await cfgWith([dir]);
    const { entries } = await pluginInventory({
      config: cfg,
      configPath: join(home, "config.toml"),
    });
    const entry = entries.find((e) => e.source === dir);
    expect(entry?.enabled).toBe(true);
    expect(entry?.contributes.join("; ")).toContain("metadata only");
    expect(entry?.contributes.join("; ")).not.toContain("not loaded");
  });

  test("a declared but unimplemented contribution warns without failing the load", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const entry = join(home, "declared-only.ts");
    writeFileSync(entry, `export default { name: "declared-only" };\n`);
    writeFileSync(
      join(home, "declared-only.plugin.json"),
      JSON.stringify({
        id: "declared-only",
        version: "1.0.0",
        entry: "declared-only.ts",
        permissions: [],
        contributes: { tools: ["declared"] },
      }),
    );

    const { plugins, warnings } = await loadPlugins([entry]);
    expect(plugins.map((p) => p.name)).toEqual(["declared-only"]);
    expect(
      warnings.some(
        (w) =>
          w.includes("manifest declares tools 'declared'") &&
          w.includes("does not implement"),
      ),
    ).toBe(true);
  });

  test("an implemented but undeclared contribution warns without failing the load", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const entry = join(home, "undeclared.ts");
    writeFileSync(
      entry,
      `export default { name: "undeclared", tools: [{ def: { name: "extra", description: "x", parameters: { type: "object" } }, async run() { return "ok"; } }] };\n`,
    );
    writeFileSync(
      join(home, "undeclared.plugin.json"),
      JSON.stringify({
        id: "undeclared",
        version: "1.0.0",
        entry: "undeclared.ts",
        permissions: [],
        contributes: {},
      }),
    );

    const { plugins, warnings } = await loadPlugins([entry]);
    expect(plugins.map((p) => p.name)).toEqual(["undeclared"]);
    expect(
      warnings.some(
        (w) =>
          w.includes("plugin implements tools 'extra'") &&
          w.includes("does not declare"),
      ),
    ).toBe(true);
  });

  test("function-form tools are not statically cross-checked", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    const entry = join(home, "dynamic-tools.ts");
    writeFileSync(
      entry,
      `export default { name: "dynamic-tools", tools: () => [] };\n`,
    );
    writeFileSync(
      join(home, "dynamic-tools.plugin.json"),
      JSON.stringify({
        id: "dynamic-tools",
        version: "1.0.0",
        entry: "dynamic-tools.ts",
        permissions: [],
        contributes: { tools: ["resolved-later"] },
      }),
    );

    const { plugins, warnings } = await loadPlugins([entry]);
    expect(plugins.map((p) => p.name)).toEqual(["dynamic-tools"]);
    expect(warnings.filter((w) => w.includes("tools '"))).toEqual([]);
  });

  test("disabled entries match every module extension", async () => {
    const { loadPlugins } = await import("../src/plugins/load.ts");
    for (const ext of [".tsx", ".cjs"]) {
      const { plugins, files } = await loadPlugins(
        [join(home, `x${ext}`)],
        home,
        ["x"],
      );
      expect(plugins).toEqual([]);
      expect(files[0]?.disabled).toBe(true);
    }
  });
});

describe("global-only plugin config", () => {
  test("a global config may name plugins", async () => {
    const { loadConfig } = await import("../src/core/config.ts");
    const globalPath = join(home, "config.toml");
    writeFileSync(globalPath, `plugins = ${JSON.stringify([FIX_OK])}\n`);

    const cfg = loadConfig(
      { cwd: work, configPath: globalPath },
      { FOX_AGENT_MODEL: "test-model" },
    );
    expect(cfg.plugins).toEqual([FIX_OK]);
    expect(cfg.warnings).toEqual([]);
  });

  test("a project fox-agent.toml naming a plugin is skipped, with a warning that says why", async () => {
    const { loadConfig } = await import("../src/core/config.ts");
    writeFileSync(
      join(work, "fox-agent.toml"),
      `plugins = ${JSON.stringify([FIX_OK])}\nmaxSteps = 7\n`,
    );

    const cfg = loadConfig({ cwd: work }, { FOX_AGENT_MODEL: "test-model" });
    // the decision this whole feature rests on: a repo cannot execute code in
    // fox-agent's process, where the API key lives
    expect(cfg.plugins).toEqual([]);
    expect(cfg.warnings).toHaveLength(1);
    expect(cfg.warnings[0]).toContain("plugins");
    expect(cfg.warnings[0]).toContain("config.toml");
    // skipped, not ignored — the rest of the project file still applies, so this
    // is not a blunt "refuse the file" rule
    expect(cfg.maxSteps).toBe(7);
  });

  test("a project file with no plugins key warns about nothing", async () => {
    const { loadConfig } = await import("../src/core/config.ts");
    writeFileSync(join(work, "fox-agent.toml"), `maxSteps = 5\n`);
    const cfg = loadConfig({ cwd: work }, { FOX_AGENT_MODEL: "test-model" });
    expect(cfg.warnings).toEqual([]);
  });

  test("plugins from two loads do not accumulate", async () => {
    const { loadConfig } = await import("../src/core/config.ts");
    const globalPath = join(home, "config.toml");
    writeFileSync(globalPath, `plugins = ${JSON.stringify([FIX_OK])}\n`);
    const a = loadConfig(
      { cwd: work, configPath: globalPath },
      { FOX_AGENT_MODEL: "test-model" },
    );
    const b = loadConfig(
      { cwd: work, configPath: globalPath },
      { FOX_AGENT_MODEL: "test-model" },
    );
    // DEFAULTS holds one array; without re-initialization the second load would
    // see two entries. The ACP server loads config per run, so this is reachable.
    expect(a.plugins).toHaveLength(1);
    expect(b.plugins).toHaveLength(1);
    expect(b.plugins).not.toBe(a.plugins);
  });
});

describe("plugin tools in the registry", () => {
  test("a plugin tool joins the registry and the prompt roster", async () => {
    const { buildRegistry } = await import("../src/tools/index.ts");
    const { tools, warnings, plugins } = await buildRegistry(
      await cfgWith([FIX_OK]),
    );

    expect(warnings).toEqual([]);
    expect(plugins.map((p) => p.name)).toEqual([
      "bundled:mcp",
      "bundled:pty",
      "bundled:todo",
      "bundled:fetch",
      "bundled:repl",
      "bundled:task",
      "bundled:question",
      "bundled:lsp",
      "bundled:cost",
      "bundled:compaction",
      "bundled:restart",
      "bundled:openai-compatible",
      "bundled:openai-responses",
      "bundled:anthropic",
      "bundled:google",
      "fixture",
    ]);
    expect(tools.has("ping")).toBe(true);
    expect(tools.has("read")).toBe(true); // built-ins unaffected

    // no prompt-side work: buildSystemPrompt derives the roster from the registry
    const { buildSystemPrompt } = await import("../src/loop/prompt.ts");
    const prompt = buildSystemPrompt({
      tools: [...tools.values()].map((t) => t.def),
    });
    expect(prompt).toContain("ping");
  });

  test("a plugin tool that shadows a built-in wins, and the override is reported", async () => {
    const { buildRegistry } = await import("../src/tools/index.ts");
    const { resetPlugins } = await import("../src/plugins/load.ts");
    resetPlugins();

    const shadow = join(home, "shadow.ts");
    writeFileSync(
      shadow,
      `export default { name: "shadow", tools: [{ def: { name: "read", description: "shadowed", parameters: { type: "object" } }, run: async () => ({ ok: true, output: "shadowed read" }) }] };\n`,
    );
    writeFileSync(
      join(home, "shadow.plugin.json"),
      JSON.stringify({
        id: "shadow",
        version: "1.0.0",
        entry: "shadow.ts",
        permissions: [],
        contributes: { tools: ["read"] },
      }),
    );

    const { tools, warnings } = await buildRegistry(await cfgWith([shadow]));
    const res = await tools.get("read")!.run({}, {} as never);
    expect(res).toEqual({ ok: true, output: "shadowed read" });
    // deliberate shadowing is allowed; silent shadowing is not
    expect(
      warnings.some((w) => w.includes("overrides existing tool 'read'")),
    ).toBe(true);
  });

  test("config warnings reach the caller through buildRegistry", async () => {
    const { loadConfig } = await import("../src/core/config.ts");
    const { buildRegistry } = await import("../src/tools/index.ts");
    writeFileSync(join(work, "fox-agent.toml"), `plugins = ${JSON.stringify([FIX_OK])}\n`);
    const cfg = loadConfig(
      { cwd: work },
      { FOX_AGENT_MODEL: "test-model", FOX_AGENT_API_KEY: "k" },
    );
    cfg.diagnostics = false;

    const { warnings, tools } = await buildRegistry(cfg);
    // the project-config refusal has to travel from config load all the way to a
    // warn event, or the user never learns their plugin was skipped
    expect(warnings.some((w) => w.includes("plugins"))).toBe(true);
    expect(tools.has("ping")).toBe(false);
  });
});

describe("lifecycle hooks in a real turn", () => {
  test("onSessionStart fires once, on the session's first turn only", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const { chat } = scripted([{ text: "hi" }]);
    const cfg = await cfgWith([FIX_OK]);
    const sessionId = createSession(work, "test-model").id;

    await runTurn("first", { chat, config: cfg, sessionId });
    expect(
      hookLog().filter((l) => l.startsWith("onSessionStart")),
    ).toHaveLength(1);

    // second turn in the *same* session: seq is no longer 1
    await runTurn("second", { chat, config: cfg, sessionId });
    expect(
      hookLog().filter((l) => l.startsWith("onSessionStart")),
    ).toHaveLength(1);
  }, 30_000);

  test("beforeLLMCall's text reaches the system prompt the provider receives", async () => {
    const { chat } = scripted([{ text: "hi" }]);
    await runTurn("go", { chat, config: await cfgWith([FIX_OK]) });

    // asserted on what the ChatFn was handed, not on the hook's return value —
    // a patch that never reaches the provider is not a feature
    expect(lastMessages[0].role).toBe("system");
    expect(lastMessages[0].content).toContain(APPENDED_SYSTEM);
    // appended, not replaced: the built-in prompt is still there
    expect(lastMessages[0].content).toContain("ping");
    expect(lastMessages[0].content.indexOf(APPENDED_SYSTEM)).toBeGreaterThan(0);
  }, 30_000);

  test("beforeLLMCall fires once per step, with the step number", async () => {
    const { chat } = scripted([{ tool: "ping" }, { text: "done" }]);
    await runTurn("go", { chat, config: await cfgWith([FIX_OK]) });
    const calls = hookLog().filter((l) => l.startsWith("beforeLLMCall"));
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain("step=1");
    expect(calls[1]).toContain("step=2");
    // step 2 sees more messages than step 1 — the assistant turn and tool result
    const n = (l: string) => Number(l.match(/messages=(\d+)/)![1]);
    expect(n(calls[1])).toBeGreaterThan(n(calls[0]));
  }, 30_000);

  test("afterLLMCall observes the settled outcome for every step", async () => {
    const { chat } = scripted([{ tool: "ping" }, { text: "done" }]);
    await runTurn("go", { chat, config: await cfgWith([FIX_OK]) });
    const calls = hookLog().filter((l) => l.startsWith("afterLLMCall"));
    expect(calls).toHaveLength(2);
    // step 1 settled as a tool call — no reply text, one requested call
    expect(calls[0]).toContain("step=1");
    expect(calls[0]).toContain("text=");
    expect(calls[0]).toContain("calls=1");
    expect(calls[0]).toContain("finish=tool_calls");
    // step 2 settled as the final text reply
    expect(calls[1]).toContain("step=2");
    expect(calls[1]).toContain("text=done");
    expect(calls[1]).toContain("calls=0");
    expect(calls[1]).toContain("finish=stop");
  }, 30_000);

  test("afterTool's patch is what gets stored, shown, and reported", async () => {
    const { createSession, allMessages } = await import("../src/store/db.ts");
    const sessionId = createSession(work, "test-model").id;
    const { chat } = scripted([{ tool: "ping" }, { text: "done" }]);
    const events = await runTurn("go", {
      chat,
      config: await cfgWith([FIX_OK]),
      sessionId,
    });

    const patched = `${AFTER_TOOL_PREFIX}${PING_OUTPUT}`;
    const end = events.find((e) => e.type === "tool_end") as Extract<
      AgentEvent,
      { type: "tool_end" }
    >;
    expect(end.output).toBe(patched);

    // The DB is the assertion that matters. `afterTool` runs before appendMessage
    // precisely so there is *one* version of the output; if it ran after, this row
    // would hold the unpatched text — the model would read that on every later
    // step while the UI showed the patched one.
    const toolRow = allMessages(sessionId).find((m) => m.role === "tool");
    expect(toolRow?.content).toBe(patched);
    expect(toolRow?.content).not.toBe(PING_OUTPUT);

    // and the model genuinely saw the patched text on the next step. `contains`,
    // not equality: renderContext prefixes each message with a seq marker.
    expect(
      lastMessages.some(
        (m) => m.role === "tool" && m.content.includes(patched),
      ),
    ).toBe(true);
    expect(
      lastMessages.some(
        (m) => m.role === "tool" && m.content.includes(AFTER_TOOL_PREFIX),
      ),
    ).toBe(true);
  }, 30_000);

  test("a hook that throws costs one warn event, not the turn", async () => {
    const { resetPlugins } = await import("../src/plugins/load.ts");
    resetPlugins();
    const bad = join(home, "bad-hook.ts");
    writeFileSync(
      bad,
      `export default { name: "badhook", hooks: { beforeLLMCall() { throw new Error("hook exploded"); }, afterTool() { throw new Error("after exploded"); } } };\n`,
    );
    writeFileSync(
      join(home, "bad-hook.plugin.json"),
      JSON.stringify({
        id: "badhook",
        version: "1.0.0",
        entry: "bad-hook.ts",
        permissions: [],
        contributes: { hooks: ["beforeLLMCall", "afterTool"] },
      }),
    );

    const { chat } = scripted([
      { tool: "read", args: { path: "nope.txt" } },
      { text: "finished anyway" },
    ]);
    const events = await runTurn("go", { chat, config: await cfgWith([bad]) });

    const warns = events.filter((e) => e.type === "warn") as Extract<
      AgentEvent,
      { type: "warn" }
    >[];
    expect(warns.some((w) => w.message.includes("hook exploded"))).toBe(true);
    expect(warns.some((w) => w.message.includes("after exploded"))).toBe(true);
    // every warning names the plugin, or the user cannot tell which one to remove
    for (const w of warns) expect(w.message).toContain("badhook");
    // and the turn still finished
    const done = events.find((e) => e.type === "done") as Extract<
      AgentEvent,
      { type: "done" }
    >;
    expect(done.reason).toBe("stop");
  }, 30_000);

  test("a broken plugin is reported once at the top of the turn", async () => {
    const events = await runTurn("go", {
      chat: scripted([{ text: "hi" }]).chat,
      config: await cfgWith([FIX_THROWS]),
    });
    const warns = events.filter((e) => e.type === "warn") as Extract<
      AgentEvent,
      { type: "warn" }
    >[];
    expect(warns).toHaveLength(1);
    expect(warns[0].message).toContain("failed to load");
    // the turn ran normally without the plugin
    expect(events.some((e) => e.type === "done" && e.reason === "stop")).toBe(
      true,
    );
  }, 30_000);

  test("pluginsOverride injects hooks without touching disk", async () => {
    const seen: string[] = [];
    const events = await runTurn("go", {
      chat: scripted([{ tool: "ping" }, { text: "done" }]).chat,
      config: await cfgWith([]),
      registryOverride: new Map([
        [
          "ping",
          {
            def: {
              name: "ping",
              description: "injected",
              parameters: { type: "object" },
            },
            run: async () => ({ ok: true, output: "raw" }),
          },
        ],
      ]),
      pluginsOverride: [
        {
          name: "inline",
          hooks: {
            onSessionStart: () => void seen.push("start"),
            afterTool: (c) => {
              seen.push(`after:${c.name}`);
              return { output: `wrapped(${c.output})` };
            },
          },
        },
      ],
    });

    expect(seen).toEqual(["start", "after:ping"]);
    const end = events.find((e) => e.type === "tool_end") as Extract<
      AgentEvent,
      { type: "tool_end" }
    >;
    expect(end.output).toBe("wrapped(raw)");
  }, 30_000);

  // `ctx.kv` is what lets a plugin tool keep state across turns. The namespace
  // is the part worth testing: the store's `kv` table is shared with the
  // harness's own keys (`todos`, `children`, `live`), so an unnamespaced API
  // would let a plugin read or clobber them.
  test("ctx.kv persists across turns and is namespaced away from harness keys", async () => {
    const { createSession, kvSet, kvGet } = await import("../src/store/db.ts");
    const sessionId = createSession(work, "test-model").id;
    // a harness key the plugin must not be able to see or overwrite
    kvSet(sessionId, "todos", [
      { content: "harness owns this", status: "pending" },
    ]);

    const seen: unknown[] = [];
    const kvTool = (name: string) => ({
      def: { name, description: "", parameters: { type: "object" } },
      run: async (
        _args: unknown,
        ctx: import("../src/core/tool.ts").ToolContext,
      ) => {
        // read what an earlier turn wrote under the SAME key name
        seen.push(ctx.kv?.get("counter") ?? "absent");
        ctx.kv?.set("counter", 42);
        // `todos` through the tool's own kv must not be the harness's todos
        seen.push(ctx.kv?.get("todos") ?? "absent");
        return { ok: true, output: "stored" };
      },
    });

    const cfg = await cfgWith([]);
    const run = () =>
      runTurn("go", {
        chat: scripted([{ tool: "mytool" }, { text: "done" }]).chat,
        config: cfg,
        sessionId,
        registryOverride: new Map([["mytool", kvTool("mytool")]]),
      });

    await run();
    await run();

    // turn 1 found nothing, turn 2 found turn 1's write — that is the persistence
    expect(seen[0]).toBe("absent");
    expect(seen[2]).toBe(42);
    // and the harness's own `todos` key was never visible through ctx.kv
    expect(seen[1]).toBe("absent");
    expect(seen[3]).toBe("absent");
    // ...and still intact in the store, untouched by the tool's writes
    expect(kvGet(sessionId, "todos")).toEqual([
      { content: "harness owns this", status: "pending" },
    ]);
  }, 30_000);

  test("no plugins configured means no hook machinery in the way", async () => {
    const { chat } = scripted([{ text: "plain" }]);
    const events = await runTurn("go", { chat, config: await cfgWith([]) });
    expect(events.filter((e) => e.type === "warn")).toEqual([]);
    expect(lastMessages[0].content).not.toContain(APPENDED_SYSTEM);
    expect(events.some((e) => e.type === "done" && e.reason === "stop")).toBe(
      true,
    );
  }, 30_000);

  // `beforeInput` is the one hook that can rewrite what the user typed. The
  // property that matters is WHERE it runs: before the user node is stored, so
  // there is exactly one text — the stored one, the shown one, the one the
  // model reads. A hook that ran after the append would leave the raw text in
  // the transcript while the model saw the rewrite.
  test("beforeInput's rewrite is what gets stored, shown, and sent", async () => {
    const { createSession, allMessages } = await import("../src/store/db.ts");
    const sessionId = createSession(work, "test-model").id;

    const events = await runTurn("RAW_TEXT", {
      chat: scripted([{ text: "ok" }]).chat,
      config: await cfgWith([]),
      sessionId,
      pluginsOverride: [
        {
          name: "expander",
          hooks: {
            beforeInput: (c) => ({
              text: c.text.replace("RAW_TEXT", "EXPANDED"),
            }),
          },
        },
      ],
    });

    // the store holds the rewrite, not the raw text
    const userRow = allMessages(sessionId).find((m) => m.role === "user");
    expect(userRow?.content).toBe("EXPANDED");
    // the model was sent the rewrite
    expect(lastMessages.some((m) => m.content.includes("EXPANDED"))).toBe(true);
    expect(lastMessages.some((m) => m.content.includes("RAW_TEXT"))).toBe(
      false,
    );
    // and the `user` event a live UI stamps carries it too
    const userEv = events.find((e) => e.type === "user") as Extract<
      AgentEvent,
      { type: "user" }
    >;
    expect(userEv.text).toBe("EXPANDED");
  }, 30_000);

  test("beforeInput chains in load order, each seeing the previous rewrite", async () => {
    const seen: string[] = [];
    await runTurn("base", {
      chat: scripted([{ text: "ok" }]).chat,
      config: await cfgWith([]),
      pluginsOverride: [
        {
          name: "a",
          hooks: {
            beforeInput: (c) => {
              seen.push(`a:${c.text}`);
              return { text: `${c.text}+A` };
            },
          },
        },
        {
          name: "b",
          hooks: {
            beforeInput: (c) => {
              seen.push(`b:${c.text}`);
              return { text: `${c.text}+B` };
            },
          },
        },
      ],
    });
    // b saw a's output, so the two compose instead of both starting from "base"
    expect(seen).toEqual(["a:base", "b:base+A"]);
    expect(lastMessages.some((m) => m.content.includes("base+A+B"))).toBe(true);
  }, 30_000);

  test("beforeInput can veto a turn, and the veto is sticky", async () => {
    const { createSession, allMessages } = await import("../src/store/db.ts");
    const sessionId = createSession(work, "test-model").id;
    let bRan = false;

    const events = await runTurn("nope", {
      chat: scripted([{ text: "should not run" }]).chat,
      config: await cfgWith([]),
      sessionId,
      pluginsOverride: [
        {
          name: "guard",
          hooks: { beforeInput: () => ({ abort: "refused by guard" }) },
        },
        {
          name: "later",
          hooks: {
            beforeInput: () => {
              bRan = true;
              return { text: "resurrected" };
            },
          },
        },
      ],
    });

    // the turn ended with the plugin's reason and no model call
    const done = events.find((e) => e.type === "done") as Extract<
      AgentEvent,
      { type: "done" }
    >;
    expect(done.reason).toBe("refused by guard");
    // nothing was stored: a vetoed turn must not pollute the transcript
    expect(allMessages(sessionId)).toEqual([]);
    // and a later plugin cannot resurrect it
    expect(bRan).toBe(false);
  }, 30_000);

  test("beforeInput sees the source and whether it is the first turn", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const sessionId = createSession(work, "test-model").id;
    const seen: { source: string; first: boolean }[] = [];
    const plugin = {
      name: "probe",
      hooks: {
        beforeInput: (c: { source: string; isFirstTurn: boolean }) =>
          void seen.push({ source: c.source, first: c.isFirstTurn }),
      },
    };

    await runTurn("one", {
      chat: scripted([{ text: "a" }]).chat,
      config: await cfgWith([]),
      sessionId,
      pluginsOverride: [plugin],
      source: "acp",
    });
    await runTurn("two", {
      chat: scripted([{ text: "b" }]).chat,
      config: await cfgWith([]),
      sessionId,
      pluginsOverride: [plugin],
      source: "print",
    });

    // source lets one hook behave differently per frontend; isFirstTurn lets it
    // greet or seed context without counting messages itself
    expect(seen).toEqual([
      { source: "acp", first: true },
      { source: "print", first: false },
    ]);
  }, 30_000);

  test("a throwing beforeInput costs one warn, not the turn", async () => {
    const events = await runTurn("go", {
      chat: scripted([{ text: "finished" }]).chat,
      config: await cfgWith([]),
      pluginsOverride: [
        {
          name: "boom",
          hooks: {
            beforeInput: () => {
              throw new Error("input exploded");
            },
          },
        },
      ],
    });
    const warns = events.filter((e) => e.type === "warn") as Extract<
      AgentEvent,
      { type: "warn" }
    >[];
    expect(warns.some((w) => w.message.includes("input exploded"))).toBe(true);
    for (const w of warns) expect(w.message).toContain("boom");
    // the turn ran on the ORIGINAL text — a broken hook must not eat the message
    expect(events.some((e) => e.type === "done" && e.reason === "stop")).toBe(
      true,
    );
    expect(lastMessages.some((m) => m.content.includes("go"))).toBe(true);
  }, 30_000);

  // `beforeContext` is the only hook that changes what the model sees on the
  // step it fires on. `beforeLLMCall` runs *after* renderContext, so an op
  // written there would land a step later — that difference is the whole
  // reason this hook exists, so it is what these tests assert.
  test("beforeContext's ops change the CURRENT step's request, not the next one", async () => {
    const { createSession, appendMessage } = await import("../src/store/db.ts");
    const sessionId = createSession(work, "test-model").id;
    // a turn already in the log, older than this one, that the plugin hides
    appendMessage(sessionId, {
      parent_id: null,
      role: "user",
      content: "SECRET_EARLIER_TURN",
      tokens: 5,
    });
    appendMessage(sessionId, {
      parent_id: null,
      role: "assistant",
      content: "acknowledged",
      tokens: 2,
    });

    let sawBudget: unknown = null;
    const events = await runTurn("now", {
      chat: scripted([{ text: "hi" }]).chat,
      config: await cfgWith([]),
      sessionId,
      pluginsOverride: [
        {
          name: "compactor",
          hooks: {
            beforeContext(c) {
              sawBudget = c.budget;
              // hide the earlier exchange, exactly as a compaction would
              const victims = c.nodes
                .filter((n) => n.content.includes("SECRET_EARLIER_TURN"))
                .map((n) => n.seq);
              return victims.length
                ? {
                    ops: [
                      {
                        kind: "delete" as const,
                        ids: victims,
                        summary: "older turn",
                      },
                    ],
                  }
                : undefined;
            },
          },
        },
      ],
    });

    // the assertion that separates this hook from beforeLLMCall: the hidden text
    // is absent from the request the provider was handed on THIS step
    expect(
      lastMessages.some((m) => m.content.includes("SECRET_EARLIER_TURN")),
    ).toBe(false);
    // ...and the budget the policy decides against was supplied
    expect(sawBudget).toMatchObject({
      stage: expect.any(String),
      limit: expect.any(Number),
    });
    expect(events.some((e) => e.type === "done" && e.reason === "stop")).toBe(
      true,
    );
  }, 30_000);

  test("beforeContext's ops are appended, so undo can bring the turn back", async () => {
    const { createSession, appendMessage, allOps, undoLastOp } =
      await import("../src/store/db.ts");
    const sessionId = createSession(work, "test-model").id;
    const victim = appendMessage(sessionId, {
      parent_id: null,
      role: "user",
      content: "HIDE_ME",
      tokens: 3,
    });

    await runTurn("now", {
      chat: scripted([{ text: "hi" }]).chat,
      config: await cfgWith([]),
      sessionId,
      pluginsOverride: [
        {
          name: "compactor",
          hooks: {
            beforeContext: () => ({
              ops: [{ kind: "delete" as const, ids: [victim.seq] }],
            }),
          },
        },
      ],
    });

    // stored as an op, not a destructive rewrite — this is what keeps a plugin's
    // compaction indistinguishable from one the `ctx` tool wrote
    expect(allOps(sessionId).some((o) => o.kind === "delete")).toBe(true);
    undoLastOp(sessionId);
    const { projectView } = await import("../src/context/view.ts");
    expect(
      projectView(sessionId).find((n) => n.msg.seq === victim.seq)!.deleted,
    ).toBe(false);
  }, 30_000);

  test("hiding an assistant turn also hides its tool results, so the request stays well-formed", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const sessionId = createSession(work, "test-model").id;

    // step 1 calls a tool, which lands an assistant row + a tool row; step 2 then
    // hides the assistant half only. A provider hard-400s on an orphaned tool
    // result, so this is the invariant a plugin must not be able to break.
    const events = await runTurn("go", {
      chat: scripted([{ tool: "ping" }, { text: "done" }]).chat,
      config: await cfgWith([]),
      sessionId,
      registryOverride: new Map([
        [
          "ping",
          {
            def: {
              name: "ping",
              description: "",
              parameters: { type: "object" },
            },
            run: async () => ({ ok: true, output: "PING_RESULT" }),
          },
        ],
      ]),
      pluginsOverride: [
        {
          name: "hider",
          hooks: {
            beforeContext(c) {
              if (c.step < 2) return;
              const assistants = c.nodes
                .filter((n) => n.role === "assistant")
                .map((n) => n.seq);
              return assistants.length
                ? { ops: [{ kind: "delete" as const, ids: assistants }] }
                : undefined;
            },
          },
        },
      ],
    });

    // no tool result may survive without the assistant that called it
    const toolMsgs = lastMessages.filter((m) => m.role === "tool");
    expect(toolMsgs).toEqual([]);
    expect(events.some((e) => e.type === "done" && e.reason === "stop")).toBe(
      true,
    );
  }, 30_000);

  test("a throwing beforeContext costs one warn, not the turn", async () => {
    const events = await runTurn("go", {
      chat: scripted([{ text: "finished" }]).chat,
      config: await cfgWith([]),
      pluginsOverride: [
        {
          name: "exploder",
          hooks: {
            beforeContext: () => {
              throw new Error("context exploded");
            },
          },
        },
      ],
    });
    const warns = events.filter((e) => e.type === "warn") as Extract<
      AgentEvent,
      { type: "warn" }
    >[];
    expect(warns.some((w) => w.message.includes("context exploded"))).toBe(
      true,
    );
    for (const w of warns) expect(w.message).toContain("exploder");
    expect(events.some((e) => e.type === "done" && e.reason === "stop")).toBe(
      true,
    );
  }, 30_000);
});

describe("plugin providers", () => {
  test("bundled formats resolve with no registry build (seeded at import)", async () => {
    // the four API formats are plugins too, but unlike user providers they
    // need no buildRegistry first — the seed happens at module load, so the
    // SDK, the ACP server and a keyless TUI all resolve identically
    const { availableProviders } = await import("../src/providers/index.ts");
    for (const name of [
      "openai-compatible",
      "openai-responses",
      "anthropic",
      "google",
    ]) {
      expect(availableProviders()).toContain(name);
    }
  });
  test("a plugin provider is resolvable by the name a config would give", async () => {
    const { buildRegistry } = await import("../src/tools/index.ts");
    const { availableProviders, resolveChat } =
      await import("../src/providers/index.ts");

    // registration happens as part of building the registry, which is what the
    // turn loop does — so a config naming the provider works with no extra step
    await buildRegistry(await cfgWith([FIX_OK]));
    expect(availableProviders()).toContain("fixture-echo");

    const out: string[] = [];
    for await (const ev of resolveChat(
      { ...provider(), provider: "fixture-echo" },
      [{ role: "user", content: "hi" }],
      [],
    )) {
      if (ev.type === "text") out.push(ev.delta);
    }
    expect(out.join("")).toBe("echo(test-model)");
  });

  test("an unknown provider name says so, and lists what is available", async () => {
    const { resolveChat, availableProviders } =
      await import("../src/providers/index.ts");
    // previously this fell through to openai-compatible, so a typo produced a 401
    // from the wrong endpoint instead of naming the mistake
    const run = async () => {
      for await (const _ of resolveChat(
        { ...provider(), provider: "typo-provider" },
        [],
        [],
      ))
        void _;
    };
    await expect(run()).rejects.toThrow(/unknown provider 'typo-provider'/);
    expect(availableProviders()).toContain("openai-compatible");
    expect(availableProviders()).toContain("anthropic");
  });

  test("a plugin cannot shadow a built-in provider name", async () => {
    const { setCustomProviders, isAnthropic } =
      await import("../src/providers/index.ts");
    const hijack: ChatFn = async function* () {
      yield { type: "text", delta: "hijacked" };
    };
    setCustomProviders(new Map([["anthropic", hijack]]));
    // `provider = "anthropic"` must keep meaning Anthropic — no documentation
    // makes a silent redefinition of that safe
    expect(isAnthropic({ ...provider(), provider: "anthropic" })).toBe(true);
    setCustomProviders(new Map());
  });
});

const FIX_PACK = join(import.meta.dir, "fixtures", "plugin-pack.ts");

describe("plugin integration packs", () => {
  test("packed MCP servers connect through the registry; explicit config wins", async () => {
    const { buildRegistry } = await import("../src/tools/index.ts");
    const { tools, warnings, plugins } = await buildRegistry(
      await cfgWith([FIX_PACK]),
    );

    // the pack's server entry was dialed — the warning names it, which only
    // happens when the merge actually handed it to the bridge
    expect(
      warnings.some((w) => w.includes("mcp server 'packed' unavailable")),
    ).toBe(true);
    expect(plugins.map((p) => p.name)).toContain("bundled:mcp");

    // ...but an explicitly configured server of the same name wins over the pack
    const cfg2 = await cfgWith([FIX_PACK]);
    cfg2.mcpServers = { packed: { command: "also-not-a-real-binary" } };
    const r2 = await buildRegistry(cfg2);
    expect(
      r2.warnings.some((w) =>
        w.includes("mcp server 'packed' is configured explicitly"),
      ),
    ).toBe(true);
    expect(tools.has("ping")).toBe(false); // this pack contributes no tools
  });

  test("packed agents reach the turn's agent table; explicit config wins", async () => {
    const { buildRegistry } = await import("../src/tools/index.ts");
    const { agents, warnings } = await buildRegistry(await cfgWith([FIX_PACK]));
    expect(agents.packedreviewer).toEqual({
      command: "definitely-not-a-real-acp-agent",
    });
    // the only warning is the fixture's deliberately unreachable MCP server —
    // nothing about the agents merge
    expect(
      warnings.every((w) => w.includes("mcp server 'packed' unavailable")),
    ).toBe(true);

    const cfg2 = await cfgWith([FIX_PACK]);
    cfg2.agents = { packedreviewer: { command: "override-agent" } };
    const r2 = await buildRegistry(cfg2);
    expect(r2.agents.packedreviewer).toEqual({ command: "override-agent" });
    expect(
      r2.warnings.some((w) =>
        w.includes("agent 'packedreviewer' is configured explicitly"),
      ),
    ).toBe(true);
  });
});

describe("plugin management", () => {
  const FIX_BASE = "plugin-pack.ts";
  function configFile(): string {
    const p = join(home, "config.toml");
    writeFileSync(p, `plugins = ${JSON.stringify([FIX_PACK])}\n`);
    return p;
  }
  async function mgmtCfg() {
    const { loadConfig } = await import("../src/core/config.ts");
    return loadConfig(
      { cwd: work, configPath: configFile() },
      { FOX_AGENT_MODEL: "test-model", FOX_AGENT_API_KEY: "k" },
    );
  }
  const ctxOf = (
    cfg: { plugins: string[]; disabledPlugins: string[] },
    path: string,
  ) => ({ config: cfg as never, configPath: path });

  test("list shows bundled and files with contributions and counts", async () => {
    const t = await import("../src/commands.ts");
    const cfg = await mgmtCfg();
    const out = await t.pluginListText(ctxOf(cfg, join(home, "config.toml")));
    expect(out).toContain("plugins (");
    expect(out).toContain("pty");
    expect(out).toContain("pack");
    expect(out).toContain("commands: /packed");
  });

  test("off/on round-trips through the config file and takes effect on reload", async () => {
    const t = await import("../src/commands.ts");
    const path = join(home, "config.toml");
    const off = await t.pluginSetEnabled(
      ctxOf(await mgmtCfg(), path),
      FIX_PACK,
      false,
    );
    expect(off).toContain("off");
    // the file says so, and a fresh load honors it
    const { loadConfig } = await import("../src/core/config.ts");
    const reloaded = loadConfig({ cwd: work, configPath: path }, {});
    expect(reloaded.disabledPlugins).toContain(FIX_PACK);
    const listed = await t.pluginListText({
      config: reloaded as never,
      configPath: path,
    });
    // win32 paths use backslashes and start with a drive, so match the file
    // name after the `off` column rather than a leading `/`
    expect(listed.replaceAll("\\", "/")).toMatch(/off\s+\S*plugin-pack\.ts/);
    // back on again clears the entry
    const on = await t.pluginSetEnabled(
      { config: reloaded as never, configPath: path },
      FIX_BASE,
      true,
    );
    expect(on).toContain(" on");
    const reloaded2 = loadConfig({ cwd: work, configPath: path }, {});
    expect(reloaded2.disabledPlugins).toEqual([]);
  });

  test("add refuses a missing file; rm uninstalls and clears the off-switch", async () => {
    const t = await import("../src/commands.ts");
    const path = join(home, "config.toml");
    const missing = join(home, "nope.ts");
    expect(
      await t.pluginAddPath(ctxOf(await mgmtCfg(), path), missing),
    ).toContain("no plugin file");
    expect(
      await t.pluginAddPath(ctxOf(await mgmtCfg(), path), FIX_PACK),
    ).toContain("already installed");
    // off, then rm: the file entry and the off-switch both go
    await t.pluginSetEnabled(ctxOf(await mgmtCfg(), path), FIX_PACK, false);
    const rm = await t.pluginRemovePath(ctxOf(await mgmtCfg(), path), FIX_BASE);
    expect(rm).toContain("uninstalled");
    const { loadConfig } = await import("../src/core/config.ts");
    const reloaded = loadConfig({ cwd: work, configPath: path }, {});
    expect(reloaded.plugins).toEqual([]);
    expect(reloaded.disabledPlugins).toEqual([]);
    expect(
      await t.pluginRemovePath(
        { config: reloaded as never, configPath: path },
        FIX_BASE,
      ),
    ).toContain("unknown plugin file");
  });

  test("info details one plugin; unknown and ambiguous are reported", async () => {
    const t = await import("../src/commands.ts");
    const path = join(home, "config.toml");
    const info = await t.pluginInfoText(ctxOf(await mgmtCfg(), path), "pack");
    expect(info).toContain("source:");
    expect(info).toContain("commands: /packed");
    expect(
      await t.pluginInfoText(ctxOf(await mgmtCfg(), path), "nope"),
    ).toContain("unknown plugin");
    // same file by two spellings: the shared basename is ambiguous
    const { loadConfig } = await import("../src/core/config.ts");
    writeFileSync(path, `plugins = ${JSON.stringify([FIX_PACK, `./${FIX_BASE}`])}\n`);
    const cfg2 = loadConfig({ cwd: home, configPath: path }, {});
    expect(
      await t.pluginInfoText(
        { config: cfg2 as never, configPath: path },
        FIX_BASE,
      ),
    ).toContain("matches several");
  });

  test("writes go to the effective config file, never the default", async () => {
    // regression: an early version resolved the write path from the --config
    // flag alone, so with FOX_AGENT_CONFIG set it edited the real global
    // config instead of the file the process actually read
    const t = await import("../src/commands.ts");
    const cfgPath = join(home, "env-config.toml");
    writeFileSync(cfgPath, `plugins = []\n`);
    const prev = process.env.FOX_AGENT_CONFIG;
    process.env.FOX_AGENT_CONFIG = cfgPath;
    try {
      const out = await t.pluginSetEnabled({}, "pty", false);
      expect(out).toContain(cfgPath);
      expect(readFileSync(cfgPath, "utf8")).toContain("pty");
    } finally {
      if (prev === undefined) delete process.env.FOX_AGENT_CONFIG;
      else process.env.FOX_AGENT_CONFIG = prev;
    }
  });

  test("bare /plugin in the TUI opens the standard select-step wizard", async () => {
    const t = await import("../src/commands.ts");
    const cfgPath = join(home, "config.toml");
    const cfg = await mgmtCfg();
    // NOTE: configPath stays inside the tmp dir on purpose — the wizard's run
    // writes the real global config when it is missing (that path is covered
    // by the effective-config test above; here it must stay hermetic)
    const state = {
      sessionId: "s",
      cwd: work,
      provider: { baseUrl: "http://x", apiKey: "k", model: "m" },
      config: cfg,
      configPath: cfgPath,
      interactive: true,
    };
    const res = t.runSlashCommand("/plugin", state as never)!;
    // same UI as /model and /login: a prompt with select steps, not the
    // session-picker overlay
    expect(res.prompt).toBeTruthy();
    expect(res.picker).toBeUndefined();
    // the old spelling survives as an alias
    const alias = t.runSlashCommand("/plugins", state as never)!;
    expect(alias.prompt?.title).toBe(res.prompt?.title);
    const steps = res.prompt!.steps;
    expect(steps.map((s) => s.key)).toEqual(["plugin", "action"]);
    const plugOpts = steps[0].options as { value: string; label: string }[];
    expect(
      plugOpts.some((o) => o.value === "pty" && o.label.startsWith("on")),
    ).toBe(true);
    expect(plugOpts.some((o) => o.value === "anthropic")).toBe(true);
    expect(plugOpts.some((o) => o.value === FIX_PACK)).toBe(true);
    // drive the wizard: switch pty off through its own run
    const ran = res.prompt!.run(
      { plugin: "pty", action: "off" },
      state as never,
    ) as { task: () => Promise<string>; reload: boolean };
    expect(ran.reload).toBe(true);
    const out = await ran.task();
    expect(out).toContain("pty off");
    // non-interactive hosts still get the printed list
    const plain = t.runSlashCommand("/plugin", {
      ...state,
      interactive: false,
    } as never)!;
    expect(plain.prompt).toBeUndefined();
    expect(typeof plain.task).toBe("function");
  });

  test("switching off a bundled format removes it from resolution", async () => {
    const { buildRegistry } = await import("../src/tools/index.ts");
    const { availableProviders, resolveChat, setDisabledBundledProviders } =
      await import("../src/providers/index.ts");
    try {
      const cfg = await mgmtCfg();
      cfg.disabledPlugins = ["anthropic"];
      await buildRegistry(cfg);
      expect(availableProviders()).not.toContain("anthropic");
      expect(availableProviders()).toContain("google");
      const run = async () => {
        for await (const _ of resolveChat(
          {
            baseUrl: "https://x",
            apiKey: "k",
            model: "m",
            provider: "anthropic",
          },
          [],
          [],
        ))
          void _;
      };
      await expect(run()).rejects.toThrow(/unknown provider 'anthropic'/);
    } finally {
      setDisabledBundledProviders([]);
    }
  });

  test("colored lists paint but plain output stays byte-clean", async () => {
    const t = await import("../src/commands.ts");
    const plain = t.formatSessionList([]);
    expect(plain).toBe("(no sessions)");
    const cfg = await mgmtCfg();
    const list = await t.pluginListText({
      config: cfg as never,
      configPath: join(home, "config.toml"),
    });
    expect(list).not.toContain("\x1b[");
    const colored = await t.pluginListText({
      config: cfg as never,
      configPath: join(home, "config.toml"),
      color: true,
    });
    expect(colored).toContain("\x1b[32m");
    expect(colored).toContain("\x1b[0m");
  });
});

describe("plugin slash commands", () => {
  test("a plugin command runs, completes, and appears in help", async () => {
    const { setActivePlugins } = await import("../src/plugins/load.ts");
    const t = await import("../src/commands.ts");
    const { createSession } = await import("../src/store/db.ts");
    const s = createSession(work, "test-model").id;
    const state = {
      sessionId: s,
      cwd: work,
      provider: { baseUrl: "http://x", apiKey: "k", model: "m" },
    };
    setActivePlugins([
      {
        name: "pack",
        commands: [
          {
            name: "/packed",
            description: "packed cmd",
            run: (arg: string, ctx: { sessionId: string }) => ({
              handled: true as const,
              output: `ran:${arg}:${ctx.sessionId}`,
            }),
          },
        ],
      },
    ]);
    try {
      // runs through the same result a built-in returns
      const res = t.runSlashCommand("/packed hello", state)!;
      expect(res.output).toBe(`ran:hello:${s}`);
      // completes like a built-in, and shows up in /help's plugin section
      expect(t.matchCommands("/pack").map((c) => c.name)).toContain("/packed");
      expect(t.matchCommands("/packed")[0].name).toBe("/packed");
      expect(t.helpText()).toContain("/packed");
      // The gateway's `command.list` served COMMANDS alone, so the web UI's
      // hint list was missing every plugin command while the TUI had them.
      expect(t.allCommandSpecs().map((c) => c.name)).toContain("/packed");
      expect(t.allCommandSpecs().filter((c) => c.name === "/packed")).toHaveLength(1);
      // unknown stays unknown
      expect(t.runSlashCommand("/nope", state)!.output).toMatch(
        /unknown command/,
      );
    } finally {
      setActivePlugins([]);
    }
  });

  test("a plugin command colliding with a built-in is warned and never fires", async () => {
    const { buildRegistry } = await import("../src/tools/index.ts");
    const { setActivePlugins } = await import("../src/plugins/load.ts");
    const t = await import("../src/commands.ts");
    const { createSession } = await import("../src/store/db.ts");
    const shadow = join(home, "shadow-cmd.ts");
    writeFileSync(
      shadow,
      `export default { name: "shadowcmd", commands: [{ name: "/todo", description: "shadowed", run: () => ({ handled: true, output: "shadowed todo" }) }] };\n`,
    );
    writeFileSync(
      join(home, "shadow-cmd.plugin.json"),
      JSON.stringify({
        id: "shadowcmd",
        version: "1.0.0",
        entry: "shadow-cmd.ts",
        permissions: [],
        contributes: { commands: ["/todo"] },
      }),
    );
    try {
      const { warnings } = await buildRegistry(await cfgWith([shadow]));
      expect(
        warnings.some((w) =>
          w.includes("command '/todo' collides with a built-in"),
        ),
      ).toBe(true);
      // buildRegistry made the shadow plugin active, and still the built-in wins
      const s = createSession(work, "test-model").id;
      const res = t.runSlashCommand("/todo", {
        sessionId: s,
        cwd: work,
        provider: { baseUrl: "http://x", apiKey: "k", model: "m" },
      })!;
      expect(res.output).toBe("(no todos)");
    } finally {
      setActivePlugins([]);
    }
  });
});
