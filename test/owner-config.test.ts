/**
 * Owner-daemon config ownership: atomic writes, global-only reads, file
 * watching with last-good fallback, and the config IPC surface.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConfigError } from "../src/core/errors.ts";
import { loadConfig, saveConfigValues } from "../src/core/config.ts";
import { createDaemonConfig, providerFromConfig } from "../src/owner/config.ts";
import type { McpHost } from "../src/mcp/pool.ts";

let home: string;
let prevEnv: { home?: string; config?: string };

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "fox-owner-cfg-"));
  prevEnv = {
    home: process.env.FOX_AGENT_HOME,
    config: process.env.FOX_AGENT_CONFIG,
  };
  process.env.FOX_AGENT_HOME = home;
  process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
});

afterEach(() => {
  if (prevEnv.home === undefined) delete process.env.FOX_AGENT_HOME;
  else process.env.FOX_AGENT_HOME = prevEnv.home;
  if (prevEnv.config === undefined) delete process.env.FOX_AGENT_CONFIG;
  else process.env.FOX_AGENT_CONFIG = prevEnv.config;
  rmSync(home, { recursive: true, force: true });
});

function fakeMcp() {
  const declarations: Record<string, unknown>[] = [];
  const mcp: McpHost = {
    handle: async () => ({}),
    declare: (_key, servers) => {
      declarations.push(servers ?? {});
    },
    dropConn: () => {},
    close: async () => {},
    tools: async () => ({ tools: new Map(), warnings: [] }),
  };
  return { mcp, declarations };
}

async function waitFor(cond: () => boolean, ms = 5_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > deadline) throw new Error("timed out waiting for condition");
    await Bun.sleep(30);
  }
}

describe("saveConfigValues + globalOnly loadConfig", () => {
  test("writes atomically with 0600, deletes keys, rejects unknown keys", () => {
    const path = join(home, "config.toml");
    writeFileSync(path, 'model = "old"\n\n[extra]\nkeep = true\n');
    const out = saveConfigValues({ model: "new", maxSteps: 7 });
    expect(out).toBe(path);
    const parsed = loadConfig({ configPath: path, cwd: home, globalOnly: true });
    expect(parsed.model).toBe("new");
    expect(parsed.maxSteps).toBe(7);
    // round-trip of an unknown table is preserved
    expect(readFileSync(path, "utf8")).toContain("[extra]");
    if (process.platform !== "win32") {
      expect(statSync(path).mode & 0o777).toBe(0o600);
    }

    saveConfigValues({ maxSteps: undefined });
    expect(loadConfig({ configPath: path, globalOnly: true }).maxSteps).not.toBe(7);

    expect(() => saveConfigValues({ notARealKey: 1 })).toThrow(ConfigError);
    // no leftover temp files from either the success or the refusal
    expect(readdirSync(home).filter((f) => f.includes(".tmp-"))).toEqual([]);
  });

  test("globalOnly ignores project fox-agent.toml and AGENTS.md", () => {
    const project = join(home, "proj");
    mkdirSync(project, { recursive: true });
    const cfgPath = join(home, "config.toml");
    writeFileSync(cfgPath, 'model = "global-model"\n');
    writeFileSync(join(project, "fox-agent.toml"), 'model = "project-model"\n');
    writeFileSync(join(project, "AGENTS.md"), "PROJECT RULES");

    const normal = loadConfig({ configPath: cfgPath, cwd: project });
    expect(normal.model).toBe("project-model");
    expect(normal.projectInstructions).toContain("PROJECT RULES");

    const globalOnly = loadConfig({
      configPath: cfgPath,
      cwd: project,
      globalOnly: true,
    });
    expect(globalOnly.model).toBe("global-model");
    expect(globalOnly.projectInstructions).toBe("");
  });
});

describe("createDaemonConfig", () => {
  test("set, external edit watch, last-good fallback, and per-cwd instructions", async () => {
    const path = join(home, "config.toml");
    writeFileSync(path, 'model = "first"\nmaxSteps = 3\n');
    const { mcp } = fakeMcp();
    const seen: string[] = [];
    const ctl = createDaemonConfig({
      mcp,
      onChange: (snap, info) => seen.push(`${snap.config.model}:${info.reason}`),
    });
    try {
      expect(ctl.current().config.model).toBe("first");

      // IPC-style write
      const r = await ctl.set({ model: "second" });
      expect(r.ok).toBe(true);
      expect(ctl.current().config.model).toBe("second");
      expect(ctl.current().hash).not.toBe("");
      expect(seen).toContain("second:set");

      // External atomic rename (like an editor save) is caught by the dir watch
      const tmp = `${path}.new`;
      writeFileSync(tmp, 'model = "third"\nmaxSteps = 4\n');
      const { renameSync } = await import("node:fs");
      renameSync(tmp, path);
      await waitFor(() => ctl.current().config.model === "third");

      // Invalid TOML must NOT wipe the live config; a later fix still lands.
      writeFileSync(path, 'model = "broken\n');
      await Bun.sleep(400);
      expect(ctl.current().config.model).toBe("third");
      expect(existsSync(path)).toBe(true);

      writeFileSync(path, 'model = "fourth"\n');
      await waitFor(() => ctl.current().config.model === "fourth");
      expect(seen.some((s) => s === "fourth:watch")).toBe(true);

      // Session cwd instructions are layered on without polluting global state
      const projA = join(home, "a");
      const projB = join(home, "b");
      mkdirSync(projA);
      mkdirSync(projB);
      writeFileSync(join(projA, "AGENTS.md"), "RULES A");
      expect(ctl.configFor(projA).projectInstructions).toContain("RULES A");
      expect(ctl.configFor(projB).projectInstructions).not.toContain("RULES A");
      expect(ctl.current().config.projectInstructions).toBe("");

      expect(providerFromConfig(ctl.current().config).model).toBe("fourth");
    } finally {
      ctl.close();
    }
  }, 20_000);

  test("boots on defaults when the config file is malformed, then hot-applies a fix", async () => {
    const path = join(home, "config.toml");
    writeFileSync(path, "not = [valid");
    const { mcp } = fakeMcp();
    const ctl = createDaemonConfig({ configPath: path, mcp });
    try {
      expect(ctl.current().config.model).toBeTruthy();
      writeFileSync(path, 'model = "recovered"\n');
      // 15 s, not the 5 s default: the watcher debounces 150 ms and the reload
      // (config parse + plugin import) can take seconds on a loaded machine —
      // under a full `bun test` run the 5 s budget expired once.
      await waitFor(() => ctl.current().config.model === "recovered", 15_000);
    } finally {
      ctl.close();
    }
  }, 15_000);
});

describe("owner daemon config IPC", () => {
  test("config.get / config.set / config.reload + config_changed broadcast", async () => {
    const path = join(home, "config.toml");
    writeFileSync(path, 'model = "ipc-start"\nmaxSteps = 5\n');
    const sock = join(home, "owner.sock");
    const proc = Bun.spawn(
      [process.execPath, "run", join(import.meta.dir, "..", "src", "cli.ts"), "--owner-daemon", sock],
      {
        cwd: home,
        env: { ...process.env, FOX_AGENT_HOME: home, FOX_AGENT_CONFIG: path },
        stdin: "ignore",
        stdout: "ignore",
        stderr: "ignore",
      },
    );
    try {
      const { connectIpc, Link } = await import("../src/core/ipc.ts");
      const { connect } = await import("node:net");
      let link: InstanceType<typeof Link> | undefined;
      const pushes: Record<string, unknown>[] = [];
      const deadline = Date.now() + 10_000;
      while (!link && Date.now() < deadline) {
        try {
          const sockConn = connect(sock);
          await new Promise<void>((res, rej) => {
            sockConn.once("connect", () => res());
            sockConn.once("error", rej);
          });
          link = new Link(sockConn, undefined, (m) => pushes.push(m));
        } catch {
          await Bun.sleep(50);
        }
      }
      expect(link).toBeDefined();
      const l = link!;
      const req = async (msg: Record<string, unknown>) =>
        (await l.request(msg, 5_000)) as Record<string, unknown>;

      const initial = await req({ method: "config.get", cwd: home });
      expect(initial.ok).toBe(true);
      expect((initial.config as { model: string }).model).toBe("ipc-start");

      const setRes = await req({
        method: "config.set",
        values: { model: "ipc-set" },
      });
      expect(setRes.ok).toBe(true);
      expect(readFileSync(path, "utf8")).toContain('model = "ipc-set"');
      await waitFor(() => pushes.some((p) => p.type === "config_changed"));
      const notice = pushes.find((p) => p.type === "config_changed")!;
      expect((notice.config as { model: string }).model).toBe("ipc-set");

      // Unknown key refused, file untouched
      const bad = await req({
        method: "config.set",
        values: { typoKey: 123 },
      });
      expect(bad.ok).toBe(false);
      expect(readFileSync(path, "utf8")).not.toContain("typoKey");

      // External edit + explicit reload
      writeFileSync(path, 'model = "external"\nmaxSteps = 9\n');
      const rel = await req({ method: "config.reload" });
      expect(rel.ok).toBe(true);
      const after = await req({ method: "config.get" });
      expect((after.config as { model: string }).model).toBe("external");
      expect((after.config as { maxSteps: number }).maxSteps).toBe(9);

      const ping = await req({ method: "ping" });
      expect(typeof ping.configHash).toBe("string");
      l.sock.destroy();
      void connectIpc;
    } finally {
      proc.kill("SIGKILL");
    }
  }, 25_000);
});
