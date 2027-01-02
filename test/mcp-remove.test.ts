// Removing a server from the live local MCP pool.
//
// `mcpAddServers` only grows the pool: it dials new/changed servers and leaves
// every other slot alone. Without a removal path a server deleted from
// [mcpServers] kept its slot, child process and tools forever.
// `mcpRemoveServers` closes those slots explicitly.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeTmp } from "./fixtures/tmp.ts";

const FIXTURE = join(import.meta.dir, "fixtures", "mcp-server.ts");
const SDK_SERVER = join(
  import.meta.dir,
  "..",
  "node_modules",
  "@modelcontextprotocol",
  "sdk",
  "dist",
  "esm",
  "server",
  "index.js",
);
const CAN_RUN = existsSync(SDK_SERVER);

let home: string;

beforeEach(async () => {
  // The pool cache is module-level, so a slot another test file left behind
  // (plugins.test.ts dials a "packed" server) would be counted by mcpStatus()
  // here. Start from a clean pool rather than trusting file order.
  await (await import("../src/mcp/client.ts")).closeMcp();
  home = mkdtempSync(join(tmpdir(), "fox-mcp-remove-"));
  process.env.FOX_AGENT_HOME = home;
  // BOTH (see test/mcp.test.ts): loadConfig falls back to ~/.config otherwise
  process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
});

afterEach(async () => {
  // module-level cache outlives a test — leaked children would poison the next one
  const { closeMcp } = await import("../src/mcp/client.ts");
  await closeMcp();
  removeTmp(home);
});

/**
 * Per-process token carried in the fixture's argv, so a parallel test file's
 * children cannot be counted here: `ps` matches are machine-wide.
 */
const SCOPE = `sc${process.pid}${Math.random().toString(36).slice(2, 6)}`;

function fixtureCfg(names: string[]) {
  const out: Record<string, { command: string; args: string[] }> = {};
  for (const n of names)
    out[n] = {
      command: process.execPath,
      args: ["run", FIXTURE, "--scope", SCOPE],
    };
  return out;
}

/** Live processes running THIS file's fixture, so a leaked child is observable. */
function fixtureProcs(): number {
  // `-ww` so a long socket path is not truncated — macOS ps truncates without it.
  const p = Bun.spawnSync(["ps", "-ww", "-eo", "args"]);
  return p.stdout
    .toString()
    .split("\n")
    .filter((l) => l.includes("mcp-server.ts") && l.includes(SCOPE)).length;
}

describe.skipIf(!CAN_RUN)("mcpRemoveServers", () => {
  test("drops a removed server's slot, tools and child while the rest keep working", async () => {
    const { mcpAddServers, mcpRemoveServers, mcpCatalog, mcpStatus } =
      await import("../src/mcp/client.ts");

    const warnings = await mcpAddServers(fixtureCfg(["a", "b"]));
    expect(warnings).toEqual([]);
    expect(Object.keys(mcpCatalog()).sort()).toEqual(["a", "b"]);
    expect(fixtureProcs()).toBe(2);

    await mcpRemoveServers(["b"]);

    // slot and catalog entry are gone
    expect(Object.keys(mcpCatalog())).toEqual(["a"]);
    expect(Object.keys(mcpStatus())).toEqual(["a"]);

    // the tool face dropped b's tools and still carries a's
    const face =
      (await import("../src/mcp/client.ts")).mcpToolDef(mcpCatalog())
        .description ?? "";
    expect(face).toContain("a/echo");
    expect(face).not.toContain("b/echo");
  }, 30_000);

  test("(a) a removed server is unreachable and still-present one still runs", async () => {
    const { mcpAddServers, mcpRemoveServers, mcpTools } =
      await import("../src/mcp/client.ts");
    const cfgs = fixtureCfg(["a", "b"]);
    await mcpAddServers(cfgs);
    await mcpRemoveServers(["b"]);

    // key recomputed from the remaining slots: a whole-config call for just `a`
    // hits the cache (identical Map) instead of tearing the pool down
    const cached = await mcpTools({ a: cfgs.a });
    const mcp = cached.tools.get("mcp")!;
    expect(mcp).toBeDefined();

    const gone = (await mcp.run(
      { server: "b", tool: "echo", arguments: { message: "x" } },
      {} as never,
    )) as {
      ok: boolean;
      output: string;
    };
    expect(gone.ok).toBe(false);
    expect(gone.output).toContain("no MCP server 'b'");

    const worked = await mcp.run(
      { server: "a", tool: "echo", arguments: { message: "hi" } },
      {} as never,
    );
    expect(worked).toEqual({ ok: true, output: "echo: hi" });

    // the removed server's child was closed: one fixture process remains
    for (let i = 0; i < 50 && fixtureProcs() > 1; i++) await Bun.sleep(100);
    expect(fixtureProcs()).toBe(1);
  }, 30_000);

  test("(b) removing an unknown name (or with no pool at all) is a no-op", async () => {
    const { mcpAddServers, mcpRemoveServers, mcpCatalog, mcpTools, closeMcp } =
      await import("../src/mcp/client.ts");

    // no cache yet
    await expect(mcpRemoveServers(["ghost"])).resolves.toBeUndefined();

    const cfgs = fixtureCfg(["a"]);
    await mcpAddServers(cfgs);
    const before = mcpCatalog();
    const toolsBefore = (await mcpTools({ a: cfgs.a })).tools;

    await mcpRemoveServers(["nope", "also-nope"]);

    expect(mcpCatalog()).toEqual(before);
    expect((await mcpTools({ a: cfgs.a })).tools).toBe(toolsBefore);
    const res = await toolsBefore
      .get("mcp")!
      .run(
        { server: "a", tool: "echo", arguments: { message: "ok" } },
        {} as never,
      );
    expect(res).toEqual({ ok: true, output: "echo: ok" });

    // and with an explicitly cleared cache
    closeMcp();
    await expect(mcpRemoveServers(["a"])).resolves.toBeUndefined();
  }, 30_000);

  test("(c) a removed server can be added back", async () => {
    const { mcpAddServers, mcpRemoveServers, mcpCatalog, mcpTools } =
      await import("../src/mcp/client.ts");
    const cfgs = fixtureCfg(["a", "b"]);
    await mcpAddServers(cfgs);
    await mcpRemoveServers(["b"]);

    const warnings = await mcpAddServers({ b: cfgs.b });
    expect(warnings).toEqual([]);
    expect(Object.keys(mcpCatalog()).sort()).toEqual(["a", "b"]);

    const face = (await mcpTools(cfgs)).tools.get("mcp")!;
    expect(face.def.description).toContain("a/echo");
    expect(face.def.description).toContain("b/echo");
    const res = await face.run(
      { server: "b", tool: "echo", arguments: { message: "back" } },
      {} as never,
    );
    expect(res).toEqual({ ok: true, output: "echo: back" });
  }, 30_000);
});
