/**
 * Gateway state consistency regressions:
 *  - watching a session twice (or one browser tab + a second client) must not
 *    overwrite other localSubs listeners or clobber an existing TUI host, and
 *    unwatching must remove only the engine's own listener and host;
 *  - `attachSessionHost` disposer detaches only its own host (`detachHostIf`);
 *  - ui.js pins the stop-button / subscription / optimistic-bubble contracts.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TurnOwner } from "../src/loop/steer.ts";
import { removeTmp } from "./fixtures/tmp.ts";

let dir: string;
let prevHome: string | undefined;

beforeEach(() => {
  prevHome = process.env.FOX_AGENT_HOME;
  dir = mkdtempSync(join(tmpdir(), "fox-gw-state-"));
  process.env.FOX_AGENT_HOME = dir;
});

afterEach(async () => {
  const { closeAll } = await import("../src/store/db.ts");
  closeAll();
  if (prevHome === undefined) delete process.env.FOX_AGENT_HOME;
  else process.env.FOX_AGENT_HOME = prevHome;
  removeTmp(dir);
});

describe("GatewayEngine subscription & host lifecycle", () => {
  test("watch/unwatch preserves foreign localSubs listeners and existing TUI host", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const { GatewayEngine } = await import("../src/gateway/engine.ts");
    const s = createSession(dir, "test-model", "test");
    const owner = new TurnOwner();

    // A TUI window already owns the host for this session
    const tuiHost = { provider: () => ({ model: "tui-model", baseUrl: "http://x", apiKey: "k" }) };
    owner.attachHost(s.id, tuiHost);

    const foreignListener = () => {};
    const localSubs = new Map<string, Set<(m: Record<string, unknown>) => void>>([
      [s.id, new Set([foreignListener])],
    ]);
    const pushed: Record<string, unknown>[] = [];
    const bridge = {
      publish: () => {},
      localSubs,
      owner,
      enqueueTurn: () => ({ turnId: "t1", queued: 0 }),
      attachSessionHost: (opts: { sessionId: string }) => {
        const host = { provider: () => ({ model: "gw", baseUrl: "http://x", apiKey: "k" }) };
        owner.attachHost(opts.sessionId, host);
        return () => owner.detachHostIf(opts.sessionId, host);
      },
      detachSessionHost: (id: string) => owner.detachHost(id),
      abortSession: (id: string) => owner.abortTurn(id),
      config: { current: () => ({ config: { model: "test-model" }, provider: { model: "test-model", baseUrl: "http://x", apiKey: "k" } }) },
      activeTurnCount: () => 0,
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const engine = new GatewayEngine(bridge as any, { push: (_s, m) => pushed.push(m), pushClient: () => {} });

    engine.watch(s.id);
    engine.watch(s.id);
    expect(localSubs.get(s.id)?.has(foreignListener)).toBe(true);
    // TUI host was NOT replaced by gateway watch
    expect(owner.hasHost(s.id)).toBe(true);

    engine.unwatch(s.id);
    // One watcher left: listener still subscribed
    expect(localSubs.get(s.id)?.has(foreignListener)).toBe(true);
    engine.unwatch(s.id);
    // Engine's listener removed, foreign listener kept, TUI host untouched
    expect(localSubs.get(s.id)?.has(foreignListener)).toBe(true);
    expect(localSubs.get(s.id)?.size).toBe(1);
    expect(owner.hasHost(s.id)).toBe(true);
    void pushed;
  });

  test("gateway host is detached on last unwatch and never steals a TUI host", async () => {
    const { createSession } = await import("../src/store/db.ts");
    const { GatewayEngine } = await import("../src/gateway/engine.ts");
    const owner = new TurnOwner();
    const s = createSession(dir, "test-model", "test");

    const bridge = {
      publish: () => {},
      localSubs: new Map<string, Set<(m: Record<string, unknown>) => void>>(),
      owner,
      enqueueTurn: () => ({ turnId: "t1", queued: 0 }),
      attachSessionHost: (opts: { sessionId: string }) => {
        if (owner.hasHost(opts.sessionId)) return () => {};
        const host = { provider: () => ({ model: "gw", baseUrl: "http://x", apiKey: "k" }) };
        owner.attachHost(opts.sessionId, host);
        return () => owner.detachHostIf(opts.sessionId, host);
      },
      detachSessionHost: (id: string) => owner.detachHost(id),
      abortSession: (id: string) => owner.abortTurn(id),
      config: { current: () => ({ config: { model: "test-model" }, provider: { model: "test-model", baseUrl: "http://x", apiKey: "k" } }) },
      activeTurnCount: () => 0,
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const engine = new GatewayEngine(bridge as any, { push: () => {}, pushClient: () => {} });
    engine.watch(s.id);
    expect(owner.hasHost(s.id)).toBe(true);
    // A TUI attaches while gateway is watching -> TUI host wins; gateway unwatch must not detach TUI's host
    const tuiHost = { provider: () => ({ model: "tui-model", baseUrl: "http://x", apiKey: "k" }) };
    owner.attachHost(s.id, tuiHost);
    engine.unwatch(s.id);
    expect(owner.hasHost(s.id)).toBe(true);
  });

  test("detachHostIf only detaches the matching host", () => {
    const owner = new TurnOwner();
    const h1 = { provider: () => ({ model: "a", baseUrl: "http://x", apiKey: "k" }) };
    const h2 = { provider: () => ({ model: "b", baseUrl: "http://x", apiKey: "k" }) };
    owner.attachHost("s", h1);
    owner.attachHost("s", h2);
    owner.detachHostIf("s", h1);
    expect(owner.hasHost("s")).toBe(true);
    owner.detachHostIf("s", h2);
    expect(owner.hasHost("s")).toBe(false);
  });
});

describe("gateway ui.js state contracts", () => {
  test("running/stop/subscription/optimistic bubble handlers are wired without clobbering state", () => {
    const js = readFileSync(join(import.meta.dir, "../src/gateway/assets/ui.js.txt"), "utf8");
    // Stop button must not be permanently hidden and running state must be per-session
    expect(js).not.toContain('classList.toggle("hidden", S.running && false)');
    expect(js).toContain("runningBy");
    expect(js).toContain("syncSubscriptions()");
    // Watch/unwatch on backend must not overwrite localSubs sets
    const eng = readFileSync(join(import.meta.dir, "../src/gateway/engine.ts"), "utf8");
    expect(eng).not.toContain("this.bridge.localSubs.set(sessionId, new Set([fn]))");
  });

  test("sidebar pages folders lazily and is folded by default", () => {
    const js = readFileSync(join(import.meta.dir, "../src/gateway/assets/ui.js.txt"), "utf8");
    // folder summary + offset paging replace the old one-shot 150-session list
    // the call now carries the Work/Chat mode filter, so match the method name
    expect(js).toContain('rpc("sessions.folders",');
    expect(js).toContain("offset");
    expect(js).toContain("hasMore");
    expect(js).not.toContain("rows.slice(0, 30)");
    // a folder opens only for the active chat / a running turn / an explicit toggle
    expect(js).toContain("function isFolderOpen");
    expect(js).toContain("function loadFolderPage");
  });
});
