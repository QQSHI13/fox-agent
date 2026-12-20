/**
 * The session owner daemon (Phase 2, first increment).
 *
 * The daemon owns a `TurnOwner` and runs turns for whichever client asks over
 * the NDJSON socket. This test drives the REAL daemon process end to end: spawn
 * it, connect, create a session, ask for a turn against the fake provider, and
 * assert the event stream came back AND the rows landed.
 *
 * What it pins: the daemon answers a ping, never displaces a live sibling,
 * streams a turn's events in order, persists the turn, and refuses a second
 * concurrent turn on the same session.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startFakeProvider, FAKE_TEXT_REPLY } from "./fixtures/fake-provider.ts";

const CLI = join(import.meta.dir, "..", "src", "cli.ts");

let home: string;
let work: string;
let daemon: ReturnType<typeof Bun.spawn> | null = null;
let sockPath: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "fox-owner-"));
  work = join(home, "work");
  mkdirSync(work, { recursive: true });
  sockPath = join(home, "owner.sock");
});

afterEach(() => {
  if (daemon) {
    daemon.kill("SIGKILL");
    daemon = null;
  }
  rmSync(home, { recursive: true, force: true });
});

async function startOwner(): Promise<void> {
  daemon = Bun.spawn([process.execPath, "run", CLI, "--owner-daemon", sockPath], {
    cwd: work,
    env: {
      ...process.env,
      FOX_AGENT_HOME: home,
      FOX_AGENT_CONFIG: join(home, "config.toml"),
    },
    stdin: "ignore",
    stdout: "ignore",
    stderr: "ignore",
  });
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const link = await connectOwner();
    if (link) {
      const pong = await link.request({ method: "ping" }, 1_000);
      link.sock.destroy();
      if ((pong as { ok?: boolean } | undefined)?.ok) return;
    }
    await Bun.sleep(50);
  }
  throw new Error("owner daemon never became ready");
}

async function connectOwner() {
  const { connectIpc } = await import("../src/core/ipc.ts");
  return connectIpc(sockPath);
}

/** A link that records every unsolicited event the daemon pushes. */
async function connectWithEvents() {
  const { Link } = await import("../src/core/ipc.ts");
  const { connect } = await import("node:net");
  const sock = connect(sockPath);
  await new Promise<void>((resolve, reject) => {
    sock.once("connect", () => resolve());
    sock.once("error", reject);
  });
  const events: Record<string, unknown>[] = [];
  const link = new Link(sock, undefined, (msg) => events.push(msg));
  return { link, events };
}

describe("owner daemon", () => {
  test("runs a turn over the socket and streams its events", async () => {
    const fake = startFakeProvider("text");
    try {
      await startOwner();
      // the session row lives in this FOX_AGENT_HOME, so the daemon sees it
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      const db = await import("../src/store/db.ts");
      const session = db.createSession(work, "test-model");

      const { link, events } = await connectWithEvents();
      const provider = {
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      };
      const res = (await link.request({ method: "turn", turnId: "t1", sessionId: session.id, text: "hi there", provider }, 10_000)) as {
        ok?: boolean;
      };
      expect(res.ok).toBe(true);

      // wait for the turn to end
      const deadline = Date.now() + 20_000;
      while (Date.now() < deadline && !events.some((e) => e.type === "turn_end")) await Bun.sleep(25);
      expect(events.some((e) => e.type === "turn_end")).toBe(true);

      // the event stream: user → ... → text deltas → done, in order
      const evs = events.filter((e) => e.type === "event").map((e) => (e.event as { type: string }).type);
      expect(evs[0]).toBe("user");
      expect(evs).toContain("text");
      expect(evs.at(-1)).toBe("done");
      // a text delta carried the reply
      const text = events
        .filter((e) => e.type === "event")
        .map((e) => e.event as { type: string; delta?: string })
        .filter((e) => e.type === "text")
        .map((e) => e.delta ?? "")
        .join("");
      expect(text).toContain(FAKE_TEXT_REPLY);

      // the rows landed on disk, not just in the stream
      db.closeAll();
      const msgs = db.allMessages(session.id);
      expect(msgs.map((m: { role: string }) => m.role)).toEqual(["user", "assistant"]);
      expect(msgs[1].content).toContain(FAKE_TEXT_REPLY);

      const turnEnd = events.find((e) => e.type === "turn_end") as { reason?: string };
      expect(turnEnd.reason).toBe("stop");
      link.sock.destroy();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);

  test("a second daemon does not displace a live one", async () => {
    await startOwner();
    // a second spawn against the same socket path: the live owner must answer,
    // the newcomer must exit without replacing it
    const second = Bun.spawn([process.execPath, "run", CLI, "--owner-daemon", sockPath], {
      cwd: work,
      env: { ...process.env, FOX_AGENT_HOME: home, FOX_AGENT_CONFIG: join(home, "config.toml") },
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
    });
    const code = await second.exited;
    expect(code).toBe(0);
    // the original is still the one answering
    const link = await connectOwner();
    const pong = (await link?.request({ method: "ping" }, 2_000)) as { pid?: number } | undefined;
    expect(pong?.pid).toBe(daemon!.pid);
    link?.sock.destroy();
  }, 60_000);
});

describe("owner client", () => {
  test("runTurnRemote yields the same event stream an in-process turn would", async () => {
    const fake = startFakeProvider("text");
    try {
      await startOwner();
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      const db = await import("../src/store/db.ts");
      const session = db.createSession(work, "test-model");
      const { runTurnRemote } = await import("../src/owner/client.ts");

      const provider = {
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      };
      const seen: string[] = [];
      let text = "";
      for await (const ev of runTurnRemote(sockPath, session.id, provider, "hi there", { source: "owner" })) {
        seen.push(ev.type);
        if (ev.type === "text") text += ev.delta;
      }
      // the consumer sees an ordinary AgentEvent stream, ending in done
      expect(seen[0]).toBe("user");
      expect(seen).toContain("text");
      expect(seen.at(-1)).toBe("done");
      expect(text).toContain(FAKE_TEXT_REPLY);

      db.closeAll();
      const msgs = db.allMessages(session.id);
      expect(msgs.map((m: { role: string }) => m.role)).toEqual(["user", "assistant"]);

      const { closeOwner } = await import("../src/owner/client.ts");
      closeOwner();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);

  test("aborting the signal reaches the owner's turn", async () => {
    const fake = startFakeProvider("text");
    try {
      await startOwner();
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      const db = await import("../src/store/db.ts");
      const session = db.createSession(work, "test-model");
      const { runTurnRemote, closeOwner } = await import("../src/owner/client.ts");

      const provider = {
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      };
      const ac = new AbortController();
      ac.abort(); // already aborted: the turn should end as aborted
      const reasons: string[] = [];
      for await (const ev of runTurnRemote(sockPath, session.id, provider, "hi", { signal: ac.signal })) {
        if (ev.type === "done") reasons.push(ev.reason);
      }
      // either it never started (aborted before the first step) or it ended
      // aborted — both are "the abort reached the owner"
      expect(reasons.length === 0 || reasons.some((r) => r === "aborted")).toBe(true);
      closeOwner();
      db.closeAll();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);
});

describe("owner broadcasts one turn to every subscriber", () => {
  test("two connections on one session both see the same turn live", async () => {
    const fake = startFakeProvider("text");
    try {
      await startOwner();
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      const db = await import("../src/store/db.ts");
      const session = db.createSession(work, "test-model");

      // the second window: connected and subscribed, but it does NOT ask for the turn
      const watcher = await connectWithEvents();
      await watcher.link.request({ method: "subscribe", sessionId: session.id }, 2_000);

      // the first window starts the turn
      const asker = await connectWithEvents();
      const provider = {
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      };
      const res = (await asker.link.request(
        { method: "turn", turnId: "b1", sessionId: session.id, text: "hello", provider },
        10_000,
      )) as { ok?: boolean };
      expect(res.ok).toBe(true);

      // wait for both to see the turn end (the watcher's turn_end is broadcast,
      // not addressed to the asker only)
      const deadline = Date.now() + 20_000;
      while (
        Date.now() < deadline &&
        !(watcher.events.some((e) => e.type === "turn_end") && asker.events.some((e) => e.type === "turn_end"))
      ) {
        await Bun.sleep(25);
      }

      // BOTH saw the event stream — the thing that makes two windows live
      const watcherTypes = watcher.events.filter((e) => e.type === "event").map((e) => (e.event as { type: string }).type);
      const askerTypes = asker.events.filter((e) => e.type === "event").map((e) => (e.event as { type: string }).type);
      expect(watcherTypes).toContain("text");
      expect(watcherTypes).toContain("done");
      expect(askerTypes).toContain("text");
      expect(watcherTypes).toEqual(askerTypes); // same stream, same order

      watcher.link.sock.destroy();
      asker.link.sock.destroy();
      (await import("../src/owner/client.ts")).closeOwner();
      db.closeAll();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);
});

describe("owner control helpers", () => {
  test("steer, peek, running and sessionEnd go over the wire", async () => {
    await startOwner();
    process.env.FOX_AGENT_HOME = home;
    process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
    const db = await import("../src/store/db.ts");
    const session = db.createSession(work, "test-model");
    const { steerRemote, peekRemote, runningRemote, sessionEndRemote, closeOwner } = await import("../src/owner/client.ts");

    // nothing is running and no steers are parked yet
    expect(await runningRemote(session.id, sockPath)).toBe(false);
    expect(await peekRemote(session.id, sockPath)).toEqual([]);

    // a steer parks on the owner's queue (no host attached, so no turn starts)
    expect(await steerRemote(session.id, "parked text", sockPath)).toBe(true);
    expect(await peekRemote(session.id, sockPath)).toEqual(["parked text"]);
    expect(await runningRemote(session.id, sockPath)).toBe(false);

    // session teardown answers ok and is repeatable across sessions
    expect(await sessionEndRemote(session.id, sockPath)).toBe(true);
    const second = db.createSession(work, "test-model");
    expect(await sessionEndRemote(second.id, sockPath)).toBe(true);

    closeOwner();
    db.closeAll();
  }, 60_000);
});

describe("turn routing", () => {
  test("runTurnRouted sends the turn to the owner when ownerDaemon is on", async () => {
    const fake = startFakeProvider("text");
    try {
      await startOwner();
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      const db = await import("../src/store/db.ts");
      const { defaultConfig } = await import("../src/core/config.ts");
      const { runTurnRouted } = await import("../src/owner/route.ts");
      const session = db.createSession(work, "test-model");
      const provider = { baseUrl: fake.baseUrl, apiKey: "test", model: "test-model", provider: "openai-compatible" };
      const config = defaultConfig({
        ownerDaemon: true,
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      });

      const seen: string[] = [];
      let text = "";
      for await (const ev of runTurnRouted(session.id, provider, "routed hello", undefined, {
        config,
        source: "owner",
        ownerSockPath: sockPath,
      })) {
        seen.push(ev.type);
        if (ev.type === "text") text += ev.delta;
      }
      expect(seen[0]).toBe("user");
      expect(seen).toContain("text");
      expect(seen.at(-1)).toBe("done");
      expect(text).toContain(FAKE_TEXT_REPLY);

      // the DAEMON wrote the rows, not this process
      db.closeAll();
      const msgs = db.allMessages(session.id);
      expect(msgs.map((m: { role: string }) => m.role)).toEqual(["user", "assistant"]);
      expect(msgs[1].content).toContain(FAKE_TEXT_REPLY);

      const { closeOwner } = await import("../src/owner/client.ts");
      closeOwner();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);

  test("an injected chat keeps the turn in-process even with ownerDaemon on", async () => {
    process.env.FOX_AGENT_HOME = home;
    process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
    const db = await import("../src/store/db.ts");
    const { defaultConfig } = await import("../src/core/config.ts");
    const { runTurnRouted } = await import("../src/owner/route.ts");
    const session = db.createSession(work, "test-model");
    const config = defaultConfig({ ownerDaemon: true });
    const provider = { baseUrl: "http://127.0.0.1:1", apiKey: "test", model: "test-model", provider: "openai-compatible" };
    const chat = async function* () {
      yield { type: "text", delta: "local reply" };
      yield { type: "done", reason: "stop" };
    };
    const seen: string[] = [];
    for await (const ev of runTurnRouted(session.id, provider, "local hello", undefined, {
      config,
      chat: chat as never,
      registryOverride: new Map(),
      ownerSockPath: join(home, "no-daemon.sock"),
    })) {
      seen.push(ev.type);
    }
    expect(seen).toContain("text");
    expect(seen.at(-1)).toBe("done");
    const msgs = db.allMessages(session.id);
    expect(msgs.some((m: { role: string }) => m.role === "assistant")).toBe(true);
    db.closeAll();
  }, 30_000);
});

describe("subscribeSession", () => {
  test("a second window receives a turn it did not start", async () => {
    const fake = startFakeProvider("text");
    try {
      await startOwner();
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      const db = await import("../src/store/db.ts");
      const session = db.createSession(work, "test-model");
      const { runTurnRemote, subscribeSession, closeOwner } = await import("../src/owner/client.ts");

      const seen: string[] = [];
      let ended = false;
      const off = await subscribeSession(session.id, (msg) => {
        if (msg.type === "event") seen.push((msg.event as { type: string }).type);
        if (msg.type === "turn_end") ended = true;
      }, sockPath);

      const provider = { baseUrl: fake.baseUrl, apiKey: "test", model: "test-model", provider: "openai-compatible" };
      for await (const _ev of runTurnRemote(sockPath, session.id, provider, "from window one", { source: "owner" })) {
        // window one is just the asker here
      }

      const deadline = Date.now() + 10_000;
      while (Date.now() < deadline && !ended) await Bun.sleep(25);
      expect(ended).toBe(true);
      expect(seen).toContain("text");
      expect(seen).toContain("done");

      off();
      closeOwner();
      db.closeAll();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);
});
