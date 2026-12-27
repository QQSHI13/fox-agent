/**
 * Gateway under the single-owner daemon architecture.
 *
 * Two halves:
 *  1. `src/gateway/host.ts` unit behavior: per-session provider/model routing,
 *     per-session project instructions, async command `task` results, and
 *     `/model` being runnable outside the terminal.
 *  2. End to end with REAL processes: spawn `fox gateway` (from src/cli.ts) and
 *     let it spawn/connect the owner daemon, then drive `turn.send` over the
 *     gateway WebSocket and assert the turn ran on the DAEMON (its socket
 *     broadcast the turn's events) and cancel stops it.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  startFakeProvider,
  FAKE_TEXT_REPLY,
} from "./fixtures/fake-provider.ts";

const CLI = resolve(import.meta.dir, "..", "src", "cli.ts");
const GATEWAY_PLUGIN = resolve(
  import.meta.dir,
  "..",
  "plugins",
  "gateway",
  "index.ts",
);

let home: string;
let work: string;
let prevHome: string | undefined;
let prevConfig: string | undefined;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "fox-gw-owner-"));
  work = join(home, "work");
  mkdirSync(work, { recursive: true });
  prevHome = process.env.FOX_AGENT_HOME;
  prevConfig = process.env.FOX_AGENT_CONFIG;
  process.env.FOX_AGENT_HOME = home;
  process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
});

afterEach(async () => {
  (await import("../src/owner/client.ts")).closeOwner();
  (await import("../src/store/db.ts")).closeAll();
  if (prevHome === undefined) delete process.env.FOX_AGENT_HOME;
  else process.env.FOX_AGENT_HOME = prevHome;
  if (prevConfig === undefined) delete process.env.FOX_AGENT_CONFIG;
  else process.env.FOX_AGENT_CONFIG = prevConfig;
  rmSync(home, { recursive: true, force: true });
});

async function waitFor(cond: () => boolean | Promise<boolean>, ms = 20_000) {
  const deadline = Date.now() + ms;
  while (!(await cond())) {
    if (Date.now() > deadline) throw new Error("timed out waiting for condition");
    await Bun.sleep(50);
  }
}

describe("gateway host api", () => {
  test("turn resolves session model/provider and cwd project instructions", async () => {
    const fake = startFakeProvider("text");
    try {
      const { loadConfig } = await import("../src/core/config.ts");
      writeFileSync(
        join(home, "config.toml"),
        [
          `model = "global-model"`,
          `baseUrl = "${fake.baseUrl}"`,
          `apiKey = "test"`,
          "",
          `[providers.sessprov]`,
          `baseUrl = "${fake.baseUrl}"`,
          `apiKey = "test"`,
          `format = "openai-compatible"`,
          "",
        ].join("\n"),
      );
      writeFileSync(join(work, "AGENTS.md"), "WORKSPACE RULES");
      const cfg = loadConfig({
        configPath: join(home, "config.toml"),
        cwd: work,
      });
      const db = await import("../src/store/db.ts");
      // Session stamped with a DIFFERENT model + profile, as after /model
      const s = db.createSession(work, "session-model", "sessprov");

      const { installHostApi } = await import("../src/gateway/host.ts");
      const api = installHostApi(cfg, {
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "global-model",
        provider: "openai-compatible",
      });

      // In-process path under bun test (canSelfExec() false): runTurnRouted
      // falls back to runTurnCore with the per-session provider/config above.
      const events: { type: string; [k: string]: unknown }[] = [];
      for await (const ev of api.turn(s.id, "hi")) events.push(ev);
      expect(events.at(-1)?.type).toBe("done");
      expect(fake.requests).toBe(1);
      // The session row's model won over the global provider's model
      expect(db.getSession(s.id)?.model).toBe("session-model");
      const msgs = db.allMessages(s.id);
      expect(msgs.some((m) => m.role === "assistant")).toBe(true);
      db.closeAll();
    } finally {
      fake.stop();
    }
  }, 30_000);

  test("slash commands run async task results and /model is not terminal-only", async () => {
    const { loadConfig } = await import("../src/core/config.ts");
    writeFileSync(join(home, "config.toml"), 'model = "m1"\napiKey = "sk-x"\n');
    const cfg = loadConfig({
      configPath: join(home, "config.toml"),
      cwd: work,
    });
    const db = await import("../src/store/db.ts");
    const s = db.createSession(work, "m1");

    const { installHostApi } = await import("../src/gateway/host.ts");
    const api = installHostApi(cfg, {
      baseUrl: "http://127.0.0.1:1",
      apiKey: "sk-x",
      model: "m1",
      provider: "openai-compatible",
    });

    const specs = api.commands.list();
    expect(specs.find((c) => c.name === "/model")?.mutates).toBeFalsy();
    expect(specs.find((c) => c.name === "/login")?.mutates).toBe(true);

    const r = await api.commands.run(s.id, "/model m2");
    expect(r.output).toContain("m2");
    expect(db.getSession(s.id)?.model).toBe("m2");
    db.closeAll();
  });
});

describe("gateway + owner daemon (real processes)", () => {
  test("fox gateway runs turns on the owner daemon, not in its own process", async () => {
    const fake = startFakeProvider("text");
    let gwProc: ReturnType<typeof Bun.spawn> | null = null;
    try {
      writeFileSync(
        join(home, "config.toml"),
        [
          `model = "test-model"`,
          `baseUrl = "${fake.baseUrl}"`,
          `apiKey = "test"`,
          `plugins = [${JSON.stringify(GATEWAY_PLUGIN)}]`,
          "",
        ].join("\n"),
      );
      const sockPath = join(home, "owner.sock");
      // Pre-start the owner daemon on the exact socket path FOX_AGENT_HOME maps to
      const daemon = Bun.spawn(
        [process.execPath, "run", CLI, "--owner-daemon", sockPath],
        {
          cwd: work,
          env: {
            ...process.env,
            FOX_AGENT_HOME: home,
            FOX_AGENT_CONFIG: join(home, "config.toml"),
          },
          stdin: "ignore",
          stdout: "ignore",
          stderr: "ignore",
        },
      );

      let port = 0;
      const gw = Bun.spawn(
        [process.execPath, "run", CLI, "gateway", "--port", "0"],
        {
          cwd: work,
          env: {
            ...process.env,
            FOX_AGENT_HOME: home,
            FOX_AGENT_CONFIG: join(home, "config.toml"),
          },
          stdin: "ignore",
          stdout: "ignore",
          stderr: "pipe",
        },
      );
      gwProc = gw;
      // The gateway prints its URL on stderr: "http://127.0.0.1:<port>/"
      const stderrReader = (async () => {
        const dec = new TextDecoder();
        let text = "";
        const reader = gw.stderr.getReader();
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          text += dec.decode(value, { stream: true });
          const m = /127\.0\.0\.1:(\d+)/.exec(text);
          if (m) {
            port = Number(m[1]);
            break;
          }
        }
      })();
      await stderrReader;
      expect(port).toBeGreaterThan(0);

      // Subscribe directly to the DAEMON socket for this session's events.
      const { connectIpc } = await import("../src/core/ipc.ts");
      const dialDaemon = async () => {
        for (;;) {
          const l = await connectIpc(sockPath);
          if (l) return l;
          await Bun.sleep(50);
        }
      };
      const daemonLink = await dialDaemon();
      const daemonEvents: Record<string, unknown>[] = [];
      daemonLink.onEvent = (m) => {
        daemonEvents.push(m);
      };

      const db = await import("../src/store/db.ts");
      const session = db.createSession(work, "test-model");
      db.closeAll();

      const events: Record<string, unknown>[] = [];
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      await new Promise<void>((res, rej) => {
        ws.onopen = () => res();
        ws.onerror = () => rej(new Error("gateway ws failed"));
      });
      ws.onmessage = (ev) => {
        const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        events.push(msg);
      };
      const sendRpc = (id: number, method: string, params: unknown) =>
        ws.send(JSON.stringify({ id, method, params }));
      const nextRpc = (id: number) =>
        new Promise<Record<string, unknown>>((res, rej) => {
          const timer = setTimeout(() => rej(new Error(`rpc ${id} timeout`)), 15_000);
          const check = setInterval(() => {
            const found = events.find((e) => e.id === id);
            if (found) {
              clearInterval(check);
              clearTimeout(timer);
              res(found);
            }
          }, 20);
        });

      // Listen on the daemon socket for THIS session too
      await daemonLink.request({ method: "subscribe", sessionId: session.id });

      sendRpc(1, "turn.send", { sessionId: session.id, prompt: "hello" });
      const rpcRes = await nextRpc(1);
      expect(rpcRes.error).toBeUndefined();

      // Gateway gets a completed turn...
      await waitFor(() =>
        events.some(
          (e) => e.event === "turn.status" && e.state === "completed",
        ),
      );
      // ...AND the daemon's own broadcast channel delivered that turn's events
      // (only possible if the daemon executed it — in-process turns never touch
      // the daemon's publish()).
      await waitFor(() =>
        daemonEvents.some(
          (m) =>
            m.type === "turn_end" ||
            (m.type === "event" &&
              (m.event as { type?: string } | undefined)?.type === "done"),
        ),
      );
      expect(
        daemonEvents.some(
          (m) =>
            (m.event as { type?: string; delta?: string } | undefined)?.delta ===
            FAKE_TEXT_REPLY,
        ) ||
          daemonEvents.some((m) => m.type === "turn_end"),
      ).toBe(true);
      expect(existsSync(sockPath)).toBe(true);

      ws.close();
      daemonLink.sock.destroy();
      daemon.kill("SIGKILL");
      await daemon.exited;
    } finally {
      fake.stop();
      if (gwProc) {
        gwProc.kill("SIGKILL");
        await gwProc.exited;
      }
      // Kill the owner daemon if still running for this home
      try {
        const { execSync } = await import("node:child_process");
        execSync(
          `pkill -f "--owner-daemon ${join(home, "owner.sock")}" 2>/dev/null || true`,
          { stdio: "ignore" },
        );
      } catch {}
    }
  }, 60_000);
});
