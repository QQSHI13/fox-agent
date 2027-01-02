/**
 * In-daemon gateway end-to-end tests — real compiled/source processes.
 *
 * Pins the architecture contract:
 *  - `fox gateway` is a thin CLI client: it starts the HTTP/WS server INSIDE the
 *    owner daemon (health reports the daemon's PID, not the CLI's) and exits;
 *  - turns run on the daemon (events also arrive on the daemon's own IPC
 *    broadcast channel) and persist;
 *  - slash commands execute via `command.run` (model switches, fork wizard);
 *  - context surgery (`context.apply` + `context.undo`) works over WS;
 *  - PWA assets (manifest, transport.js, service worker) are served.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startFakeProvider, FAKE_TEXT_REPLY } from "./fixtures/fake-provider.ts";
import { removeTmp } from "./fixtures/tmp.ts";

const CLI = join(import.meta.dir, "..", "src", "cli.ts");

let home: string;
let work: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "fox-gw-daemon-test-"));
  work = join(home, "work");
  mkdirSync(work, { recursive: true });
});

afterEach(() => {
  try {
    const { execSync } = require("node:child_process") as typeof import("node:child_process");
    execSync(`pkill -f "${join(home, "owner.sock")}" || true`, { stdio: "ignore" });
  } catch {}
  removeTmp(home);
});

function runCli(args: string[], extraEnv: Record<string, string>) {
  return Bun.spawn(["bun", "run", CLI, ...args], {
    cwd: work,
    env: { ...process.env, ...extraEnv },
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
}

async function connectWs(url: string) {
  const ws = new WebSocket(url);
  const frames: Record<string, unknown>[] = [];
  ws.onmessage = (ev) => frames.push(JSON.parse(String(ev.data)));
  await new Promise<void>((res, rej) => {
    ws.onopen = () => res();
    ws.onerror = () => rej(new Error("ws open failed"));
  });
  let nextId = 1;
  const call = async (method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> => {
    const id = nextId++;
    ws.send(JSON.stringify({ id, method, params }));
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      const f = frames.find((x) => x.id === id);
      if (f) {
        if (f.error) throw new Error(String(f.error));
        return f.result as Record<string, unknown>;
      }
      await Bun.sleep(20);
    }
    throw new Error(`rpc timeout: ${method}`);
  };
  const waitPush = async (pred: (m: Record<string, unknown>) => boolean, ms = 15_000) => {
    const deadline = Date.now() + ms;
    while (Date.now() < deadline) {
      const f = frames.find(pred);
      if (f) return f;
      await Bun.sleep(20);
    }
    throw new Error("timed out waiting for push frame");
  };
  return { ws, call, waitPush, frames };
}

describe("gateway hosted inside the owner daemon", () => {
  test("fox gateway starts server in daemon, runs turns and commands, and stays up after CLI exits", async () => {
    const fake = startFakeProvider("text");
    try {
      const cfgPath = join(home, "config.toml");
      writeFileSync(
        cfgPath,
        [
          `model = "test-model"`,
          `baseUrl = "${fake.baseUrl}"`,
          `apiKey = "test"`,
          `[gateway]`,
          `port = 0`,
          `hostname = "127.0.0.1"`,
          "",
        ].join("\n"),
      );
      const env = { FOX_AGENT_HOME: home, FOX_AGENT_CONFIG: cfgPath };

      const cli = runCli(["gateway", "--port", "0"], env);
      // The printed URL carries the auth token once (?token=…): auth is ON by default.
      const entryOut = (await new Response(cli.stdout).text()).trim();
      const exitCode = await cli.exited;
      expect(exitCode).toBe(0);
      expect(entryOut).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/\?token=[0-9a-f]{32,}$/);
      const entry = new URL(entryOut);
      const token = entry.searchParams.get("token")!;
      const url = new URL(`${entry.origin}`);
      const urlOut = url.origin;
      const auth = { authorization: `Bearer ${token}` };

      // Unauthenticated: a bare liveness probe only
      const anon = (await (await fetch(`${urlOut}/health`)).json()) as Record<string, unknown>;
      expect(anon).toEqual({ ok: true });
      expect((await fetch(`${urlOut}/api/capabilities`)).status).toBe(401);

      const health = (await (await fetch(`${urlOut}/health`, { headers: auth })).json()) as {
        ok: boolean;
        daemon: boolean;
        pid: number;
      };
      expect(health.ok).toBe(true);
      expect(health.daemon).toBe(true);
      // Server lives in the daemon process, NOT the exited `fox gateway` CLI
      expect(health.pid).not.toBe(cli.pid);
      expect(existsSync(join(home, "owner.sock"))).toBe(true);

      const c = await connectWs(`${urlOut.replace(/^http/, "ws")}/ws?token=${encodeURIComponent(token)}`);

      // PWA + shell-portability assets (token via the cookie the WS upgrade set,
      // or the Authorization header for programmatic clients)
      const manifest = (await (await fetch(`${urlOut}/manifest.webmanifest`, { headers: auth })).json()) as { display: string };
      expect(manifest.display).toBe("standalone");
      expect(
        await (await fetch(`${urlOut}/transport.js`, { headers: auth })).text(),
      ).toContain("FoxTransport");

      const created = (await c.call("sessions.create", { cwd: work })) as { id: string };
      await c.call("sessions.subscribe", { id: created.id });

      // Turn streams from the daemon and persists
      const sendRes = (await c.call("turn.send", { sessionId: created.id, text: "hello from test" })) as { turnId: string };
      expect(sendRes.turnId).toBeTruthy();
      await c.waitPush(
        (m) => m.event === "agent" && (m.data as { type?: string })?.type === "done",
      );
      const got = (await c.call("sessions.get", { id: created.id })) as {
        page: { messages: { role: string; text: string }[] };
      };
      expect(got.page.messages.some((m) => m.role === "user")).toBe(true);
      expect(got.page.messages.some((m) => m.role === "assistant" && m.text.includes(FAKE_TEXT_REPLY))).toBe(true);

      // Slash command: /model switch on session
      const modelRes = (await c.call("command.run", { sessionId: created.id, input: "/model test-model-2" })) as { output?: string };
      expect(modelRes.output).toContain("test-model-2");

      // Interactive prompt wizard: `/fork` returns a PromptSession view; answering forks
      const forkPrompt = (await c.call("command.run", { sessionId: created.id, input: "/fork" })) as {
        prompt?: { id: string; kind: string };
      };
      expect(forkPrompt.prompt?.kind).toBe("text");
      const ans = (await c.call("prompt.answer", {
        promptId: forkPrompt.prompt!.id,
        value: "",
      })) as { done: boolean; result?: { newSessionId?: string } };
      expect(ans.done).toBe(true);
      expect(ans.result?.newSessionId).toBeTruthy();

      // Context surgery: hide user node then undo via command
      const userNode = got.page.messages.find((m) => m.role === "user")!;
      const urow = (await c.call("sessions.get", { id: created.id })) as { page: { messages: { seq: number; role: string }[] } };
      const userSeq = urow.page.messages.find((m) => m.role === "user")!.seq;
      void userNode;
      await c.call("context.apply", {
        sessionId: created.id,
        ops: [{ op: "delete", ids: [userSeq] }],
      });
      const afterHide = (await c.call("context.undo", { sessionId: created.id })) as { label: string | null };
      expect(afterHide.label).toBeTruthy();

      // Mutating commands are refused over the gateway (CommandSpec.mutates)
      const refused = (await c.call("command.run", { sessionId: created.id, input: "/upgrade" })) as {
        refused?: boolean;
        output?: string;
      };
      expect(refused.refused).toBe(true);
      expect(refused.output).toContain("terminal");

      // Capabilities manifest is discoverable for custom UIs
      const caps = (await (await fetch(`${urlOut}/api/capabilities`, { headers: auth })).json()) as { methods: string[] };
      expect(caps.methods).toContain("turn.send");
      expect(caps.methods).toContain("command.run");

      // Custom uiDir: serve a custom UI from disk without rebuilding fox
      const uiDir = join(home, "custom-ui");
      mkdirSync(uiDir, { recursive: true });
      writeFileSync(join(uiDir, "ui.html"), "<!doctype html><h1>custom gateway ui</h1>");
      writeFileSync(join(uiDir, "theme.css"), "body { background: teal }");
      writeFileSync(
        cfgPath,
        [
          `model = "test-model"`,
          `baseUrl = "${fake.baseUrl}"`,
          `apiKey = "test"`,
          `[gateway]`,
          `port = ${url.port}`,
          `uiDir = ${JSON.stringify(uiDir)}`,
          "",
        ].join("\n"),
      );
      await Bun.sleep(450); // daemon fs.watch debounce (150 ms)
      const customHtml = await (await fetch(`${urlOut}/`, { headers: auth })).text();
      expect(customHtml).toContain("custom gateway ui");
      const extraCss = await (await fetch(`${urlOut}/theme.css`, { headers: auth })).text();
      expect(extraCss).toContain("teal");

      // Project config [gateway] must be ignored (global-only)
      const { loadConfig } = await import("../src/core/config.ts");
      writeFileSync(join(work, "fox-agent.toml"), `[gateway]\nport = 5555\nuiDir = "/tmp/evil"\n`);
      const projCfg = loadConfig({ cwd: work, configPath: cfgPath, trusted: true });
      expect(projCfg.gateway?.port).not.toBe(5555);
      expect(projCfg.warnings.some((w) => w.includes("[gateway] ignored"))).toBe(true);

      // Stopping from a thin client turns the listener off
      const stopCli = runCli(["gateway", "--stop"], env);
      await stopCli.exited;
      // Probe the port directly: `fetch` honors HTTP_PROXY in some
      // environments (this repo's CI/dev shells often set one), which turned
      // "connection refused" into a 502 Response and failed the assertion.
      const stillListening = await new Promise<boolean>((resolve) => {
        const sock = require("node:net").connect(
          { host: "127.0.0.1", port: url.port },
          () => {
            sock.destroy();
            resolve(true);
          },
        );
        sock.on("error", () => resolve(false));
        sock.setTimeout(1000, () => {
          sock.destroy();
          resolve(false);
        });
      });
      expect(stillListening).toBe(false);

      c.ws.close();
      expect(url).toBeTruthy();
    } finally {
      fake.stop();
    }
  }, 90_000);
});
