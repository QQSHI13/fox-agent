/**
 * Regressions for the gateway audit fixes:
 *  - a bogus session id never creates a session .db on disk (transcript/sessions.get);
 *  - the wizard commits a typed `custom:true` answer instead of reopening the box;
 *  - workspace diff is confined to the git root, and refuses a non-repo cwd;
 *  - origin matching is exact host:port (no wildcard loopback);
 *  - auth token is read live (rotation applies without a restart);
 *  - the UI changes panel cannot recurse forever (renderPanel/refreshWorkspace);
 *  - a `!cmd` shell is killed when the session turn is aborted.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeTmp } from "./fixtures/tmp.ts";

let dir: string;
let prevHome: string | undefined;

beforeEach(() => {
  prevHome = process.env.FOX_AGENT_HOME;
  dir = mkdtempSync(join(tmpdir(), "fox-gw-fixes-"));
  process.env.FOX_AGENT_HOME = dir;
});

afterEach(async () => {
  const { closeAll } = await import("../src/store/db.ts");
  closeAll();
  if (prevHome === undefined) delete process.env.FOX_AGENT_HOME;
  else process.env.FOX_AGENT_HOME = prevHome;
  removeTmp(dir);
});

describe("gateway transcript unknown session", () => {
  test("transcriptPage on an unknown id creates no session db file", async () => {
    const { transcriptPage } = await import("../src/gateway/transcript.ts");
    const page = transcriptPage("does-not-exist", { limit: 10 });
    expect(page.messages).toEqual([]);
    expect(page.hasMore).toBe(false);
    expect(page.stamp).toBe("0:0");
    // the session-store layout: no sqlite file appeared under the home
    const { readdirSync } = await import("node:fs");
    const walk = (p: string): string[] =>
      readdirSync(p, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(p, e.name)) : [join(p, e.name)],
      );
    expect(walk(dir).some((f) => f.includes("does-not-exist"))).toBe(false);
  });
});

describe("gateway wizard custom answer", () => {
  test("custom:true with a value commits it as the answer", async () => {
    const { PromptSession } = await import("../src/gateway/wizard.ts");
    const got: { a: Record<string, string> | null } = { a: null };
    const steps = [
      {
        key: "name",
        label: "model",
        kind: "select" as const,
        options: [{ value: "a", label: "a" }],
        custom: true,
      },
    ];
    const ps = new PromptSession(
      "p1",
      "s1",
      "pick a model",
      steps,
      (a) => { got.a = a; },
    );
    const done = ps.answer({ value: "glm-5", custom: true });
    expect(done).toBe(true);
    expect(got.a).toEqual({ name: "glm-5" });
  });

  test("custom:true without a value opens the text box (unchanged)", async () => {
    const { PromptSession } = await import("../src/gateway/wizard.ts");
    const got: { a: Record<string, string> | null } = { a: null };
    const ps = new PromptSession(
      "p2",
      "s1",
      "pick",
      [{ key: "name", label: "name", kind: "select" as const, options: [{ value: "a", label: "a" }], custom: true }],
      (a) => { got.a = a; },
    );
    expect(ps.answer({ value: "", custom: true })).toBe(false);
    expect(ps.view().entering).toBe(true);
    expect(ps.answer({ value: "typed" })).toBe(true);
    expect(got.a).toEqual({ name: "typed" });
  });
});

describe("gateway workspace diff confinement", () => {
  test("a path outside the git root is refused and a non-repo cwd returns no diff", async () => {
    const { workspaceDiff } = await import("../src/gateway/workspace.ts");
    // a real git repo as cwd
    const repo = join(dir, "repo");
    const plain = join(dir, "plain");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(repo, { recursive: true });
    mkdirSync(plain, { recursive: true });
    writeFileSync(join(repo, "a.txt"), "a\n");
    writeFileSync(join(plain, "secret.txt"), "top secret\n");
    const { execFileSync } = await import("node:child_process");
    execFileSync("git", ["init", "-q"], { cwd: repo });
    execFileSync("git", ["add", "a.txt"], { cwd: repo });
    execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init"], { cwd: repo });

    // absolute path outside the repo is refused
    await expect(workspaceDiff(repo, join(plain, "secret.txt"))).rejects.toThrow("outside workspace");
    // `../plain/secret.txt` relative escape is refused too
    await expect(workspaceDiff(repo, "../plain/secret.txt")).rejects.toThrow("outside workspace");
    // a non-repo cwd produces no diff at all (previously it could read via --no-index)
    expect((await workspaceDiff(plain, "secret.txt")).diff).toBe("");
    expect((await workspaceDiff("/", "etc/hostname")).diff).toBe("");
  }, 30_000);
});

describe("gateway server origin and auth", () => {
  test("origin must match host exactly; another loopback app and a rebinding origin are refused", async () => {
    const { createGatewayServer } = await import("../src/gateway/server.ts");
    const bridge = fakeBridge();
    const h = await createGatewayServer({ bridge, port: 0, hostname: "127.0.0.1", noAuth: true });
    try {
      // same host:port = same-origin, allowed
      const ok = await fetch(`${h.url}/health`, { headers: { origin: h.url } });
      expect(ok.status).toBe(200);
      // another loopback port (another local app) must be refused (403)
      const foreign = await fetch(`${h.url}/health`, {
        headers: { origin: "http://localhost:5173" },
      });
      expect(foreign.status).toBe(403);
      // a DNS-rebinding host that merely echoes the Host header is not a loopback name
      const evil = await fetch(`${h.url}/health`, {
        headers: { origin: "http://evil.example" },
      });
      expect(evil.status).toBe(403);
    } finally {
      await h.stop();
    }
  });

  test("auth is ON by default: no token → 401, persisted token from FOX_AGENT_HOME works", async () => {
    const { createGatewayServer } = await import("../src/gateway/server.ts");
    const { gatewayTokenPath } = await import("../src/gateway/token.ts");
    // no authToken and no noAuth: a token is generated and required
    const h = await createGatewayServer({ bridge: fakeBridge(), port: 0, hostname: "127.0.0.1" });
    try {
      expect((await fetch(`${h.url}/api/plugins`)).status).toBe(401);
      // unauthenticated /health is a bare liveness probe, no env detail
      const health = (await (await fetch(`${h.url}/health`)).json()) as Record<string, unknown>;
      expect(health).toEqual({ ok: true });
      const token = readFileSync(gatewayTokenPath(), "utf8").trim();
      expect(token.length).toBeGreaterThanOrEqual(32);
      expect(
        (await fetch(`${h.url}/api/plugins`, { headers: { authorization: `Bearer ${token}` } })).status,
      ).toBe(200);
      // the entry URL carries the token once
      expect(h.entryUrl).toContain(`?token=${encodeURIComponent(token)}`);
    } finally {
      await h.stop();
    }
  });

  test("a non-loopback bind without a token is refused", async () => {
    const { createGatewayServer } = await import("../src/gateway/server.ts");
    expect(() =>
      createGatewayServer({ bridge: fakeBridge(), port: 0, hostname: "0.0.0.0", noAuth: true }),
    ).toThrow(/without authentication/);
  });

  test("the auth token is read live, so a rotated token applies without a restart", async () => {
    const { createGatewayServer } = await import("../src/gateway/server.ts");
    let token: string | undefined = "one-token-1234567890";
    const bridge = fakeBridge();
    const h = await createGatewayServer({
      bridge,
      port: 0,
      hostname: "127.0.0.1",
      getAuthToken: () => token,
    });
    try {
      const member = (path: string, t?: string) =>
        fetch(`${h.url}${path}${t ? `?token=${t}` : ""}`);
      expect((await member("/api/plugins")).status).toBe(401);
      expect((await member("/api/plugins", "one-token-1234567890")).status).toBe(200);
      token = "two-token-1234567890";
      // old token is rejected immediately, new one accepted — no restart
      expect((await member("/api/plugins", "one-token-1234567890")).status).toBe(401);
      expect((await member("/api/plugins", "two-token-1234567890")).status).toBe(200);
      // explicit noAuth reopens the listener
      token = undefined;
      expect((await member("/api/plugins")).status).toBe(200);
    } finally {
      await h.stop();
    }
  });

  test("the token entry URL sets the session cookie, so the page's own css/js load", async () => {
    const { createGatewayServer } = await import("../src/gateway/server.ts");
    const h = await createGatewayServer({ bridge: fakeBridge(), port: 0, hostname: "127.0.0.1" });
    try {
      const entry = new URL(h.entryUrl);
      const tok = entry.searchParams.get("token")!;
      // The cookie used to be set only on the WS upgrade, which the page cannot
      // do until after its <link>/<script> requests — so ?token= loaded a 401
      // stylesheet and an unstyled page.
      const page = await fetch(h.url + "/?token=" + encodeURIComponent(tok));
      expect(page.status).toBe(200);
      const setCookie = page.headers.get("set-cookie") ?? "";
      expect(setCookie).toContain("fox_gwid=");
      expect(setCookie).toContain("HttpOnly");
      const cookie = setCookie.split(";")[0]!;
      expect((await fetch(`${h.url}/ui.css`, { headers: { cookie } })).status).toBe(200);
      expect((await fetch(`${h.url}/ui.js`, { headers: { cookie } })).status).toBe(200);
      // no token at all: still no cookie, still 401 on the page
      const anon = await fetch(`${h.url}/`);
      expect(anon.status).toBe(401);
      expect(anon.headers.get("set-cookie")).toBeNull();
    } finally {
      await h.stop();
    }
  });
});

describe("gateway UI re-entrancy and shell abort", () => {
  test("ui.js guards renderPanel against recursion", () => {
    const { readFileSync } = require("node:fs") as typeof import("node:fs");
    const js = readFileSync(join(import.meta.dir, "..", "src", "gateway", "assets", "ui.js.txt"), "utf8");
    expect(js).toContain("if (!S.panelOpen || S.panelRendering) return;");
    expect(js).toContain("S.panelRendering = true;");
    expect(js).not.toContain("S.sid && 0");
  });

  test("abort() kills the session's in-flight !cmd shell", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const { GatewayEngine } = await import("../src/gateway/engine.ts");
    const { TurnOwner } = await import("../src/loop/steer.ts");
    const s = createSession(dir, "m", "p");
    const owner = new TurnOwner();
    const pushed: Record<string, unknown>[] = [];
    const bridge = {
      publish: () => {},
      localSubs: new Map(),
      owner,
      enqueueTurn: () => ({ turnId: "t", queued: 0 }),
      attachSessionHost: () => () => {},
      detachSessionHost: () => {},
      abortSession: (id: string) => owner.abortTurn(id),
      config: {
        current: () => ({
          config: { model: "m", provider: "p", providers: {} },
          provider: { model: "m", baseUrl: "http://x", apiKey: "k" },
        }),
        configFor: () => ({ projectInstructions: "" }),
        reload: async () => {},
      },
      activeTurnCount: () => 0,
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const engine = new GatewayEngine(bridge as any, { push: (_s, m) => pushed.push(m), pushClient: () => {} });
    engine.sendMessage({ sessionId: s.id, text: "!sleep 30" });
    // wait for the shell.start announcement
    const deadline = Date.now() + 3000;
    while (!pushed.some((p) => p.event === "shell.start") && Date.now() < deadline)
      await Bun.sleep(20);
    expect(pushed.some((p) => p.event === "shell.start")).toBe(true);
    engine.abort(s.id);
    // the shell.end frame with a killed exit code arrives promptly, not after 120s
    const endDeadline = Date.now() + 5000;
    while (!pushed.some((p) => p.event === "shell.end") && Date.now() < endDeadline)
      await Bun.sleep(20);
    expect(pushed.some((p) => p.event === "shell.end")).toBe(true);
  }, 30_000);
});

describe("gateway session paging and folder summary", () => {
  test("sessions.list pages per folder and sessions.folders summarises", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const { GatewayEngine } = await import("../src/gateway/engine.ts");
    for (let i = 0; i < 5; i++) createSession("/p1", "m", "p");
    for (let i = 0; i < 2; i++) createSession("/p2", "m", "p");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const engine = new GatewayEngine(fakeBridge() as any, { push: () => {}, pushClient: () => {} });
    const p1 = engine.sessionPage("/p1", 0, 2);
    expect(p1.items.length).toBe(2);
    expect(p1.hasMore).toBe(true);
    const p2 = engine.sessionPage("/p1", 2, 2);
    expect(p2.items.length).toBe(2);
    expect(p2.hasMore).toBe(true);
    const p3 = engine.sessionPage("/p1", 4, 2);
    expect(p3.items.length).toBe(1);
    expect(p3.hasMore).toBe(false);
    // no duplicate ids across the paged sequence
    const ids = [...p1.items, ...p2.items, ...p3.items].map((s) => s.id);
    expect(new Set(ids).size).toBe(5);
    const folded = engine.folders();
    expect(folded.find((f) => f.cwd === "/p1")?.count).toBe(5);
    expect(folded.find((f) => f.cwd === "/p2")?.count).toBe(2);
    expect(folded.every((f) => f.running === false)).toBe(true);
  });
});

function fakeBridge() {
  const owner = {
    turnRunning: () => false,
    peekSteer: () => [],
    abortTurn: () => true,
  };
  return {
    publish: () => {},
    localSubs: new Map(),
    owner,
    enqueueTurn: () => ({ turnId: "t", queued: 0 }),
    attachSessionHost: () => () => {},
    detachSessionHost: () => {},
    abortSession: () => true,
    config: {
      current: () => ({
        config: { model: "m", provider: "p", providers: {} },
        provider: { model: "m", baseUrl: "http://x", apiKey: "k" },
      }),
      configFor: () => ({ projectInstructions: "" }),
      reload: async () => {},
    },
    activeTurnCount: () => 0,
  } as unknown as import("../src/gateway/types.ts").GatewayBridge;
}
