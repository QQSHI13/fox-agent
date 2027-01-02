// The MCP bridge against a real server process.
//
// Everything here was previously untested: src/mcp/client.ts had one test, for
// `buildRegistry` with *zero* servers configured, so the spawn, the handshake,
// `listTools`, the tool naming, the output cap and the two failure paths had
// never executed. The fixture in test/fixtures/mcp-server.ts is the other end.
//
// Gated on the SDK's server half being present rather than assumed: fox-agent imports
// the MCP SDK dynamically so it can run without it, and a test that hard-failed
// on a client-only install would contradict that.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BIG_LEN } from "./fixtures/mcp-server.ts";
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

/** OUT_CAP_MCP in src/mcp/client.ts — private there, restated here on purpose. */
const OUT_CAP_MCP = 30_000;

let home: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "fox-mcp-"));
  process.env.FOX_AGENT_HOME = home;
  // BOTH: loadConfig reads the global config from FOX_AGENT_CONFIG when set and
  // from ~/.config otherwise, so setting only the home left this suite asserting
  // against the developer's real config — one stray key there turned
  // `expect(warnings).toEqual([])` into a coin flip (see CLAUDE.md).
  process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
});

afterEach(async () => {
  // the module-level client cache outlives a test, so a leaked child would be
  // inherited by the next one and make failures order-dependent
  const { closeMcp } = await import("../src/mcp/client.ts");
  await closeMcp();
  removeTmp(home);
});

/**
 * Per-process token carried in the fixture's argv, so a parallel test file's
 * children cannot be counted (or killed) here: `ps` matches are machine-wide.
 */
const SCOPE = `sc${process.pid}${Math.random().toString(36).slice(2, 6)}`;

/** The fixture as an McpServerConfig. `bun run <file>` — it is TypeScript. */
function fixtureCfg(name = "fix") {
  return {
    [name]: {
      command: process.execPath,
      args: ["run", FIXTURE, "--scope", SCOPE],
    },
  };
}

/** Live processes running THIS file's fixture, so a leak is observable. */
function fixtureProcs(): number {
  // `-ww` so a long socket path is not truncated — macOS ps truncates without it.
  const p = Bun.spawnSync(["ps", "-ww", "-eo", "args"]);
  return p.stdout
    .toString()
    .split("\n")
    .filter((l) => l.includes("mcp-server.ts") && l.includes(SCOPE)).length;
}

describe.skipIf(!CAN_RUN)("mcp bridge against a live server", () => {
  test("spawns, handshakes, and exposes ONE mcp tool routing to the server", async () => {
    const { mcpTools } = await import("../src/mcp/client.ts");
    const { tools, warnings } = await mcpTools(fixtureCfg());

    expect(warnings).toEqual([]);
    // the collapse: a single `mcp` entry, not one per server tool
    expect([...tools.keys()]).toEqual(["mcp"]);

    const mcp = tools.get("mcp")!;
    // the description enumerates the reachable server/tool pairs so the model
    // can pick among them
    expect(mcp.def.description).toContain("fix");
    expect(mcp.def.description).toContain("echo");
    // the `server` param is a typed enum so the model cannot invent a server
    expect((mcp.def.parameters as any).properties.server.enum).toEqual(["fix"]);
  }, 30_000);

  test("callTool round-trips through the real server", async () => {
    const { mcpTools } = await import("../src/mcp/client.ts");
    const { tools } = await mcpTools(fixtureCfg());
    // the output is computed by the fixture, so this cannot pass unless the
    // spawn, the initialize handshake and the tools/call round trip all happened
    const res = await tools
      .get("mcp")!
      .run(
        { server: "fix", tool: "echo", arguments: { message: "hi" } },
        {} as never,
      );
    expect(res).toEqual({ ok: true, output: "echo: hi" });
  }, 30_000);

  test("a tool result flagged isError becomes a failure, not a throw", async () => {
    const { mcpTools } = await import("../src/mcp/client.ts");
    const { tools } = await mcpTools(fixtureCfg());
    const res = await tools
      .get("mcp")!
      .run({ server: "fix", tool: "boom" }, {} as never);
    // `isError: true` is a protocol-level result, distinct from a transport
    // failure; both must reach the model as text it can react to
    expect(res).toEqual({ ok: false, output: "boom: deliberate tool failure" });
  }, 30_000);

  test("oversized output is capped where the bridge caps it", async () => {
    const { mcpTools } = await import("../src/mcp/client.ts");
    const { tools } = await mcpTools(fixtureCfg());
    const res = (await tools
      .get("mcp")!
      .run({ server: "fix", tool: "big" }, {} as never)) as {
      ok: boolean;
      output: string;
    };
    expect(BIG_LEN).toBeGreaterThan(OUT_CAP_MCP); // the fixture must actually overflow
    // capped here rather than left to the turn loop's tail-cap: an MCP server can
    // return a whole file and the loop's cap is 2x larger, so without this one
    // call could swallow the window
    expect(res.output).toHaveLength(OUT_CAP_MCP);
    expect(res.ok).toBe(true);
  }, 30_000);

  test("image content parts become MediaParts, not stringified base64", async () => {
    const { mcpTools } = await import("../src/mcp/client.ts");
    const { tools } = await mcpTools(fixtureCfg());
    const res = (await tools
      .get("mcp")!
      .run({ server: "fix", tool: "shot" }, {} as never)) as {
      ok: boolean;
      output: string;
      media?: { mimeType: string; data: string }[];
    };
    // the text part stays output…
    expect(res.output).toBe("screenshot attached");
    // …and the image part is a real MediaPart — the provider layer maps it to
    // image content for vision models instead of the model reading megabytes
    // of JSON-stringified base64 out of the text
    expect(res.media).toHaveLength(1);
    expect(res.media![0].mimeType).toBe("image/png");
    expect(res.media![0].data).toStartWith("iVBORw0KGgo");
  }, 30_000);

  test("text-only results carry no media field", async () => {
    const { mcpTools } = await import("../src/mcp/client.ts");
    const { tools } = await mcpTools(fixtureCfg());
    const res = (await tools
      .get("mcp")!
      .run({ server: "fix", tool: "textonly" }, {} as never)) as {
      ok: boolean;
      media?: unknown;
    };
    expect(res.ok).toBe(true);
    expect(res.media).toBeUndefined();
  }, 30_000);

  test("routing to an unknown server or tool fails cleanly with the reachable set", async () => {
    const { mcpTools } = await import("../src/mcp/client.ts");
    const { tools } = await mcpTools(fixtureCfg());
    const bad = (await tools
      .get("mcp")!
      .run({ server: "nope", tool: "echo" }, {} as never)) as {
      ok: boolean;
      output: string;
    };
    expect(bad.ok).toBe(false);
    expect(bad.output).toContain("no MCP server 'nope'");
    const badTool = (await tools
      .get("mcp")!
      .run({ server: "fix", tool: "nope" }, {} as never)) as {
      ok: boolean;
      output: string;
    };
    expect(badTool.ok).toBe(false);
    expect(badTool.output).toContain("no tool 'nope'");
    // the reachable set now carries one-line descriptions, not bare names — a
    // bare list made the model re-guess what each tool does on the next try
    expect(badTool.output).toContain("- echo");
  }, 30_000);

  test("the tool face carries each tool's description (budgeted)", async () => {
    const { mcpTools } = await import("../src/mcp/client.ts");
    const { tools } = await mcpTools(fixtureCfg());
    const def = tools.get("mcp")!.def;
    expect(def.description).toContain("- fix/echo");
    expect(def.description).toContain("Echo the message back");
  }, 30_000);

  test("a huge catalog truncates the face instead of flooding every prompt", async () => {
    // the face rides in EVERY system prompt, so it is budgeted: past the cap
    // the roster cuts off with a count rather than taxing every turn
    const { mcpToolDef } = await import("../src/mcp/client.ts");
    const catalog: Record<string, { name: string; description: string }[]> = {
      big: Array.from({ length: 500 }, (_, i) => ({
        name: `tool_${i}`,
        description: `description number ${i} with some words`,
      })),
    };
    const def = mcpToolDef(catalog);
    expect(def.description!.length).toBeLessThan(4_500);
    expect(def.description).toContain("and");
    expect(def.description).toContain("more");
    expect(def.description).not.toContain("tool_499");
  });

  test("server progress notifications stream as tool_output deltas", async () => {
    // a long MCP call (browser navigation) used to sit silent for minutes —
    // the SDK's onprogress now forwards as live output deltas via ctx.emit
    const { mcpTools } = await import("../src/mcp/client.ts");
    const { tools } = await mcpTools(fixtureCfg());
    const events: { type: string; delta?: string }[] = [];
    const res = await tools
      .get("mcp")!
      .run({ server: "fix", tool: "progress" }, {
        sessionId: "s",
        cwd: process.cwd(),
        callId: "call-1",
        emit: (ev: unknown) =>
          events.push(ev as { type: string; delta?: string }),
      } as never);
    expect(res).toMatchObject({ ok: true, output: "progress: done" });
    const deltas = events
      .filter((e) => e.type === "tool_output")
      .map((e) => e.delta ?? "");
    expect(deltas.join("")).toContain("step one");
    expect(deltas.join("")).toContain("step two");
    expect(deltas.join("")).toContain("1/2");
  }, 30_000);

  test("tools/list_changed refreshes the face without a reconnect", async () => {
    // servers may register tools after the handshake; the slot's table and the
    // tool face must pick that up in place (opencode refreshes catalogs live)
    const { mcpTools } = await import("../src/mcp/client.ts");
    const first = await mcpTools(fixtureCfg());
    await first.tools
      .get("mcp")!
      .run(
        { server: "fix", tool: "register", arguments: { name: "dyn" } },
        {} as never,
      );
    // the notification fired before the result; the refresh is async, so poll
    let face = "";
    for (let i = 0; i < 50; i++) {
      const t = await mcpTools(fixtureCfg());
      face = t.tools.get("mcp")!.def.description ?? "";
      if (face.includes("fix/dyn")) break;
      await Bun.sleep(100);
    }
    expect(face).toContain("fix/dyn");
    expect(face).toContain("Dynamic tool dyn.");
  }, 30_000);

  test("one unreachable server warns and leaves the others working", async () => {
    const { mcpTools } = await import("../src/mcp/client.ts");
    const { tools, warnings } = await mcpTools({
      ...fixtureCfg("good"),
      bad: { command: join(home, "definitely-not-a-real-binary") },
    });

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("mcp server 'bad' unavailable");
    // the good server is unaffected — a typo'd entry must not cost the user
    // every other server they configured
    const res = await tools
      .get("mcp")!
      .run(
        { server: "good", tool: "echo", arguments: { message: "ok" } },
        {} as never,
      );
    expect(res).toEqual({ ok: true, output: "echo: ok" });
  }, 30_000);

  test("the same config is cached; a changed one reaps the old children first", async () => {
    const { mcpTools } = await import("../src/mcp/client.ts");
    const first = await mcpTools(fixtureCfg());
    const before = fixtureProcs();
    expect(before).toBeGreaterThan(0);

    // identical config: the very same Map, no second spawn
    const again = await mcpTools(fixtureCfg());
    expect(again.tools).toBe(first.tools);
    expect(fixtureProcs()).toBe(before);

    // a different config replaces the connection set rather than accumulating —
    // otherwise a config reload per ACP run would leak a child every time
    const changed = await mcpTools(fixtureCfg("renamed"));
    expect(changed.tools).not.toBe(first.tools);
    const res = await changed.tools
      .get("mcp")!
      .run(
        { server: "renamed", tool: "echo", arguments: { message: "r" } },
        {} as never,
      );
    expect(res).toEqual({ ok: true, output: "echo: r" });
    await Bun.sleep(200);
    expect(fixtureProcs()).toBe(before);
  }, 30_000);

  test("closeMcp kills the children and clears the cache", async () => {
    const { mcpTools, closeMcp } = await import("../src/mcp/client.ts");
    const first = await mcpTools(fixtureCfg());
    expect(fixtureProcs()).toBeGreaterThan(0);

    closeMcp(); // detached reap — the cache clears now, children SIGKILL in the background
    // poll instead of a fixed sleep: the reap is fire-and-forget, so give the
    // background closeClients time to deliver the kill without baking in a race
    for (let i = 0; i < 50 && fixtureProcs() > 0; i++) await Bun.sleep(100);
    expect(fixtureProcs()).toBe(0);

    // the cache went with them, so the next call is a genuine reconnect rather
    // than a Map of tools whose transport is dead
    const second = await mcpTools(fixtureCfg());
    expect(second.tools).not.toBe(first.tools);
    expect(
      await second.tools
        .get("mcp")!
        .run(
          { server: "fix", tool: "echo", arguments: { message: "again" } },
          {} as never,
        ),
    ).toEqual({
      ok: true,
      output: "echo: again",
    });
  }, 30_000);

  test("buildRegistry serves built-ins and the single mcp tool from one map", async () => {
    const { buildRegistry } = await import("../src/tools/index.ts");
    const { loadConfig } = await import("../src/core/config.ts");
    const cfg = loadConfig({ cwd: home, model: "test-model", apiKey: "k" }, {});
    cfg.mcpServers = fixtureCfg();

    const { tools, warnings } = await buildRegistry(cfg);
    expect(warnings).toEqual([]);
    expect(tools.has("read")).toBe(true); // built-ins still there
    expect(tools.has("mcp")).toBe(true);
    // and the prompt roster is derived from this map, so the mcp tool is described
    // to the model with no prompt-side work
    const { buildSystemPrompt } = await import("../src/loop/prompt.ts");
    const prompt = buildSystemPrompt({
      tools: [...tools.values()].map((t) => t.def),
    });
    expect(prompt).toContain("mcp");
  }, 30_000);
});

describe("closeMcp: a wedged server must not hang shutdown", () => {
  // The hang this pins: fox printed its resume hint and looked exited, but the
  // process sat on closeMcp's unbounded Promise.all because one stdio server's
  // client.close() never settles (measured with the npx chrome-devtools bridge
  // over WSL interop). closeClients must return on its own and SIGKILL the child.
  test("a close() that never settles returns within the deadline and kills the child", async () => {
    const { closeClients } = await import("../src/mcp/client.ts");
    // a real live child, so the kill path is exercised against a real pid
    const child = Bun.spawn(["sleep", "300"]);
    let closeCalled = false;
    const wedged = {
      close: () =>
        new Promise<void>(() => {
          closeCalled = true; // never resolves
        }),
      pid: child.pid,
      alive: true,
    };
    const t0 = Date.now();
    await closeClients([wedged]);
    const took = Date.now() - t0;
    expect(closeCalled).toBe(true);
    // bounded: the polite window, not forever (give the race a wide margin)
    expect(took).toBeLessThan(10_000);
    // the wedged server's child was force-killed, not left behind
    await Bun.sleep(100); // signal delivery
    const alive =
      Bun.spawnSync(["kill", "-0", String(child.pid)]).exitCode === 0;
    expect(alive).toBe(false);
  }, 30_000);

  test("a well-behaved close still wins the race (no premature kill of a live close)", async () => {
    const { closeClients } = await import("../src/mcp/client.ts");
    const child = Bun.spawn(["sleep", "300"]);
    let resolved = false;
    const good = {
      close: async () => {
        await Bun.sleep(50);
        resolved = true;
      },
      pid: child.pid,
      alive: true,
    };
    await closeClients([good]);
    expect(resolved).toBe(true);
    // close() settled before the deadline; the pid was already gone or just
    // reaped — either way ESRCH must be swallowed, not thrown. Signal delivery
    // is async, so give the kernel a beat before probing liveness.
    await Bun.sleep(100);
    const alive =
      Bun.spawnSync(["kill", "-0", String(child.pid)]).exitCode === 0;
    expect(alive).toBe(false);
  });
});

// image content parts become real MediaParts, not stringified base64
// (chrome-devtools screenshots used to arrive as megabytes of base64 text)
