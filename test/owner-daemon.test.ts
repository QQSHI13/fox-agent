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
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  startFakeProvider,
  FAKE_TEXT_REPLY,
} from "./fixtures/fake-provider.ts";
import { removeTmp } from "./fixtures/tmp.ts";
import { procsMatching } from "./fixtures/proc.ts";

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

afterEach(async () => {
  if (daemon) {
    daemon.kill("SIGKILL");
    // Wait for the child to actually be reaped before deleting its home. On
    // win32 a SIGKILLed process can still hold its handles (the SQLite db, the
    // socket) for a moment, and rmSync then fails EBUSY on the directory.
    await Promise.race([daemon.exited, Bun.sleep(1_000).then(() => null)]);
    daemon = null;
  }
  removeTmp(home);
});

async function startOwner(): Promise<void> {
  daemon = Bun.spawn(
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
      const res = (await link.request(
        {
          method: "turn",
          turnId: "t1",
          sessionId: session.id,
          text: "hi there",
          provider,
        },
        10_000,
      )) as {
        ok?: boolean;
      };
      expect(res.ok).toBe(true);

      // wait for the turn to end
      const deadline = Date.now() + 20_000;
      while (
        Date.now() < deadline &&
        !events.some((e) => e.type === "turn_end")
      )
        await Bun.sleep(25);
      expect(events.some((e) => e.type === "turn_end")).toBe(true);

      // the event stream: user → ... → text deltas → done, in order
      const evs = events
        .filter((e) => e.type === "event")
        .map((e) => (e.event as { type: string }).type);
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
      expect(msgs.map((m: { role: string }) => m.role)).toEqual([
        "user",
        "assistant",
      ]);
      expect(msgs[1].content).toContain(FAKE_TEXT_REPLY);

      const turnEnd = events.find((e) => e.type === "turn_end") as {
        reason?: string;
      };
      expect(turnEnd.reason).toBe("stop");
      link.sock.destroy();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);

  test("resumes an unfinished turn after a daemon restart", async () => {
    // Regression: a turn that was in flight when the owner died (crash, reload,
    // kill) used to leave the session idle with a dangling user message. The
    // inflight marker makes the next boot answer it instead.
    const fake = startFakeProvider("text");
    try {
      writeFileSync(
        join(home, "config.toml"),
        [
          `model = "test-model"`,
          `baseUrl = "${fake.baseUrl}"`,
          `apiKey = "test"`,
          `provider = "openai-compatible"`,
        ].join("\n"),
      );
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      const db = await import("../src/store/db.ts");
      const session = db.createSession(work, "test-model", "openai-compatible");
      db.appendMessage(session.id, {
        parent_id: null,
        role: "user",
        content: "unfinished question",
        tokens: 4,
      });
      const { recordInflight } = await import("../src/owner/inflight.ts");
      recordInflight({
        sessionId: session.id,
        turnId: "t-dead",
        text: "unfinished question",
        startedAt: Date.now(),
        source: "owner",
      });

      await startOwner();

      const deadline = Date.now() + 20_000;
      let roles: string[] = [];
      while (Date.now() < deadline) {
        roles = db.allMessages(session.id).map((m: { role: string }) => m.role);
        if (roles.includes("assistant")) break;
        await Bun.sleep(50);
      }
      // the user row is NOT duplicated: the resume is a continuation
      expect(roles).toEqual(["user", "assistant"]);
      const msgs = db.allMessages(session.id);
      expect(msgs[1].content).toContain(FAKE_TEXT_REPLY);
      // the marker is cleared in the turn's `finally`, which runs after the
      // assistant row is appended — wait for it rather than sampling mid-teardown
      const { inflightTurns } = await import("../src/owner/inflight.ts");
      const clearedBy = Date.now() + 5_000;
      while (Date.now() < clearedBy && inflightTurns().length > 0)
        await Bun.sleep(20);
      expect(inflightTurns().length).toBe(0);
      db.closeAll();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);

  test("resumes a turn whose user row never landed (message is not lost)", async () => {
    // Regression: the inflight marker is written BEFORE `runTurnCore` appends
    // the user row, so a daemon killed in that window left a marker whose text
    // was the only copy of the prompt. The boot sweep resumed it as a
    // continuation of whatever message happened to be last (or dropped it when
    // the session was empty), so the user's message vanished from the
    // transcript while an unrelated reply was generated.
    const fake = startFakeProvider("text");
    try {
      writeFileSync(
        join(home, "config.toml"),
        [
          `model = "test-model"`,
          `baseUrl = "${fake.baseUrl}"`,
          `apiKey = "test"`,
          `provider = "openai-compatible"`,
        ].join("\n"),
      );
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      const db = await import("../src/store/db.ts");
      // the session is EMPTY: the user row never landed
      const session = db.createSession(work, "test-model", "openai-compatible");
      const { recordInflight } = await import("../src/owner/inflight.ts");
      recordInflight({
        sessionId: session.id,
        turnId: "t-dead",
        text: "the message that must survive",
        startedAt: Date.now(),
        source: "owner",
      });

      await startOwner();

      const deadline = Date.now() + 20_000;
      let roles: string[] = [];
      while (Date.now() < deadline) {
        roles = db.allMessages(session.id).map((m: { role: string }) => m.role);
        if (roles.includes("assistant")) break;
        await Bun.sleep(50);
      }
      // the prompt is back in the transcript, answered exactly once
      expect(roles).toEqual(["user", "assistant"]);
      const msgs = db.allMessages(session.id);
      expect(msgs[0].content).toBe("the message that must survive");
      expect(msgs[1].content).toContain(FAKE_TEXT_REPLY);
      db.closeAll();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);

  test("replays a parked steer after a daemon restart", async () => {
    // Regression: the steer queue lives in TurnOwner (process memory), so a
    // daemon restart dropped whatever the user had watched land in the dock —
    // the turn kept going without the message and the text was gone.
    await startOwner();
    process.env.FOX_AGENT_HOME = home;
    process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
    const db = await import("../src/store/db.ts");
    const session = db.createSession(work, "test-model");
    const { steerRemote, peekRemote, closeOwner } = await import(
      "../src/owner/client.ts"
    );

    // no host attached -> the steer stays parked, which is what the marker on
    // disk records
    expect(await steerRemote(session.id, "steered across a restart", sockPath)).toBe(
      true,
    );
    expect(await peekRemote(session.id, sockPath)).toEqual([
      "steered across a restart",
    ]);
    closeOwner();

    // the daemon dies and a new one boots on the same home
    daemon?.kill("SIGKILL");
    await Promise.race([daemon?.exited, Bun.sleep(1_000).then(() => null)]);
    daemon = null;
    const { durableSteers } = await import("../src/owner/inflight.ts");
    expect(durableSteers().map((s) => s.text)).toEqual([
      "steered across a restart",
    ]);

    await startOwner();
    const { peekRemote: peek2, closeOwner: close2 } = await import(
      "../src/owner/client.ts"
    );
    // the replay sweep runs ~50 ms after the socket starts answering, so poll
    // for it the way the other restart tests poll for the resumed turn
    const deadline = Date.now() + 5_000;
    let parked: string[] = [];
    while (Date.now() < deadline) {
      parked = await peek2(session.id, sockPath);
      if (parked.length) break;
      await Bun.sleep(50);
    }
    expect(parked).toEqual(["steered across a restart"]);
    close2();
    db.closeAll();
  }, 60_000);

  test("replays a turn that was queued behind a busy session when the daemon died", async () => {
    const fake = startFakeProvider("text");
    try {
      writeFileSync(
        join(home, "config.toml"),
        [
          `model = "test-model"`,
          `baseUrl = "${fake.baseUrl}"`,
          `apiKey = "test"`,
          `provider = "openai-compatible"`,
        ].join("\n"),
      );
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      const db = await import("../src/store/db.ts");
      const session = db.createSession(work, "test-model", "openai-compatible");
      db.appendMessage(session.id, {
        parent_id: null,
        role: "user",
        content: "first question",
        tokens: 4,
      });
      const { recordQueue } = await import("../src/owner/inflight.ts");
      recordQueue(session.id, [
        {
          sessionId: session.id,
          turnId: "q1",
          text: "second question",
          msg: { sessionId: session.id, text: "second question" },
        },
      ]);

      await startOwner();

      const deadline = Date.now() + 20_000;
      let texts: string[] = [];
      while (Date.now() < deadline) {
        texts = db
          .allMessages(session.id)
          .map((m: { content: string }) => m.content);
        if (texts.includes("second question")) break;
        await Bun.sleep(50);
      }
      expect(texts).toContain("second question");
      // and the queue file is gone once replayed
      const { queuedTurns } = await import("../src/owner/inflight.ts");
      expect(queuedTurns().length).toBe(0);
      db.closeAll();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);

  test("replays every queued turn, not just the first", async () => {
    // Regression: the boot replay cleared the queue marker INSIDE the per-entry
    // loop, so a session with several waiting turns rewrote the file with a
    // prefix of the queue on each pass. A crash inside the loop lost the rest,
    // and the per-entry clear deleted a file the remaining entries still needed.
    const fake = startFakeProvider("text");
    try {
      writeFileSync(
        join(home, "config.toml"),
        [
          `model = "test-model"`,
          `baseUrl = "${fake.baseUrl}"`,
          `apiKey = "test"`,
          `provider = "openai-compatible"`,
        ].join("\n"),
      );
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      const db = await import("../src/store/db.ts");
      const session = db.createSession(work, "test-model", "openai-compatible");
      const { recordQueue } = await import("../src/owner/inflight.ts");
      recordQueue(session.id, [
        {
          sessionId: session.id,
          turnId: "q1",
          text: "first queued",
          msg: { sessionId: session.id, text: "first queued" },
        },
        {
          sessionId: session.id,
          turnId: "q2",
          text: "second queued",
          msg: { sessionId: session.id, text: "second queued" },
        },
      ]);

      await startOwner();

      const deadline = Date.now() + 30_000;
      let texts: string[] = [];
      while (Date.now() < deadline) {
        texts = db
          .allMessages(session.id)
          .map((m: { content: string }) => m.content);
        if (
          texts.includes("first queued") &&
          texts.includes("second queued")
        )
          break;
        await Bun.sleep(50);
      }
      expect(texts).toContain("first queued");
      expect(texts).toContain("second queued");
      // both replayed, so nothing is left on disk
      const { queuedTurns } = await import("../src/owner/inflight.ts");
      const deadline2 = Date.now() + 5_000;
      while (Date.now() < deadline2 && queuedTurns().length) await Bun.sleep(50);
      expect(queuedTurns().length).toBe(0);
      db.closeAll();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);

  test("a released steer stays durable so the next boot replays it", async () => {
    // `release` returns the undelivered text and the drain has already cleared
    // the marker, so the reply was the only copy left: a client that died
    // before reading it lost the message. Keep it on disk instead.
    await startOwner();
    process.env.FOX_AGENT_HOME = home;
    process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
    const db = await import("../src/store/db.ts");
    const session = db.createSession(work, "test-model");
    const { steerRemote, closeOwner } = await import("../src/owner/client.ts");
    const { connectIpc } = await import("../src/core/ipc.ts");

    expect(await steerRemote(session.id, "must survive a release", sockPath)).toBe(
      true,
    );
    const link = await connectIpc(sockPath);
    expect(link).not.toBeNull();
    const res = (await link!.request(
      { method: "release", sessionId: session.id },
      5_000,
    )) as { left?: string[] } | undefined;
    expect(res?.left).toEqual(["must survive a release"]);
    link?.sock.destroy();
    closeOwner();

    const { durableSteers } = await import("../src/owner/inflight.ts");
    expect(durableSteers().map((s) => s.text)).toEqual([
      "must survive a release",
    ]);
    db.closeAll();
  }, 60_000);

  test("a second daemon does not displace a live one", async () => {
    await startOwner();
    // a second spawn against the same socket path: the live owner must answer,
    // the newcomer must exit without replacing it
    const second = Bun.spawn(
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
    const code = await second.exited;
    expect(code).toBe(0);
    // the original is still the one answering
    const link = await connectOwner();
    const pong = (await link?.request({ method: "ping" }, 2_000)) as
      { pid?: number } | undefined;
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
      for await (const ev of runTurnRemote(
        sockPath,
        session.id,
        provider,
        "hi there",
        { source: "owner" },
      )) {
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
      expect(msgs.map((m: { role: string }) => m.role)).toEqual([
        "user",
        "assistant",
      ]);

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
      const { runTurnRemote, closeOwner } =
        await import("../src/owner/client.ts");

      const provider = {
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      };
      const ac = new AbortController();
      ac.abort(); // already aborted: the turn should end as aborted
      const reasons: string[] = [];
      for await (const ev of runTurnRemote(
        sockPath,
        session.id,
        provider,
        "hi",
        { signal: ac.signal },
      )) {
        if (ev.type === "done") reasons.push(ev.reason);
      }
      // either it never started (aborted before the first step) or it ended
      // aborted — both are "the abort reached the owner"
      expect(reasons.length === 0 || reasons.some((r) => r === "aborted")).toBe(
        true,
      );
      closeOwner();
      db.closeAll();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);

  test("concurrent connects share ONE cached link", async () => {
    // Regression: the TUI attaches its session subscription while the MCP pool
    // warms in parallel. Both called connectOrSpawnOwner with an empty cache and
    // each dialed its OWN link (and spawned its own daemon): only the last one
    // landed in `links`, the other leaked — holding the subscription's ref,
    // invisible to closeOwner() — so the window never drained its event loop on
    // quit and ended in the 5 s shutdown backstop.
    await startOwner();
    process.env.FOX_AGENT_HOME = home;
    process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
    const { connectOrSpawnOwner, liveOwnerLink, closeOwner } =
      await import("../src/owner/client.ts");
    const [a, b, c] = await Promise.all([
      connectOrSpawnOwner(sockPath),
      connectOrSpawnOwner(sockPath),
      liveOwnerLink(sockPath),
    ]);
    expect(a).not.toBeNull();
    expect(b).toBe(a);
    expect(c).toBe(a);
    const pids = procsMatching(sockPath).map((r) => String(r.pid));
    expect(pids).toEqual([String(daemon!.pid)]);
    closeOwner();
  }, 60_000);

  test("closeOwner releases a subscription's hold so the process can exit", async () => {
    // The other half of the shutdown hang: subscribeSession HOLDS the link (a
    // ref that keeps the event loop alive). A window that quits must drop that
    // link — closeOwner() is what gracefulExit calls — or the process outlives
    // its last await and waits for the 5 s backstop.
    await startOwner();
    const probe = join(home, "close-owner-probe.ts");
    const clientPath = join(import.meta.dir, "..", "src", "owner", "client.ts");
    writeFileSync(
      probe,
      [
        `import { subscribeSession, closeOwner } from ${JSON.stringify(clientPath)};`,
        `const off = await subscribeSession(${JSON.stringify(sockPath)}, () => {});`,
        `closeOwner();`,
        `void off;`,
      ].join("\n"),
    );
    const child = Bun.spawn({
      cmd: [process.execPath, probe],
      env: {
        ...process.env,
        FOX_AGENT_HOME: home,
        FOX_AGENT_CONFIG: join(home, "config.toml"),
      },
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
    });
    const raced = await Promise.race([
      child.exited,
      Bun.sleep(4_000).then(() => null),
    ]);
    // a held link left open would keep the child alive past its script
    if (raced === null) child.kill("SIGKILL");
    expect(raced).toBe(0);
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
      await watcher.link.request(
        { method: "subscribe", sessionId: session.id },
        2_000,
      );

      // the first window starts the turn
      const asker = await connectWithEvents();
      const provider = {
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      };
      const res = (await asker.link.request(
        {
          method: "turn",
          turnId: "b1",
          sessionId: session.id,
          text: "hello",
          provider,
        },
        10_000,
      )) as { ok?: boolean };
      expect(res.ok).toBe(true);

      // wait for both to see the turn end (the watcher's turn_end is broadcast,
      // not addressed to the asker only)
      const deadline = Date.now() + 20_000;
      while (
        Date.now() < deadline &&
        !(
          watcher.events.some((e) => e.type === "turn_end") &&
          asker.events.some((e) => e.type === "turn_end")
        )
      ) {
        await Bun.sleep(25);
      }

      // BOTH saw the event stream — the thing that makes two windows live
      const watcherTypes = watcher.events
        .filter((e) => e.type === "event")
        .map((e) => (e.event as { type: string }).type);
      const askerTypes = asker.events
        .filter((e) => e.type === "event")
        .map((e) => (e.event as { type: string }).type);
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

  test("a second turn on a busy session waits its turn instead of being refused", async () => {
    // Every window has the same rights: a request that arrives while another
    // window's turn is live is QUEUED, then runs once the session is free —
    // two turns never interleave one transcript.
    const fake = startFakeProvider("text");
    try {
      await startOwner();
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      const db = await import("../src/store/db.ts");
      const session = db.createSession(work, "test-model");
      const provider = {
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      };

      const one = await connectWithEvents();
      const two = await connectWithEvents();
      const a = (await one.link.request(
        {
          method: "turn",
          turnId: "q1",
          sessionId: session.id,
          text: "first",
          provider,
        },
        10_000,
      )) as {
        ok?: boolean;
        queued?: number;
      };
      expect(a.ok).toBe(true);
      // the second request is ACCEPTED (not refused) and reports its queue depth
      const b = (await two.link.request(
        {
          method: "turn",
          turnId: "q2",
          sessionId: session.id,
          text: "second",
          provider,
        },
        10_000,
      )) as {
        ok?: boolean;
        queued?: number;
      };
      expect(b.ok).toBe(true);

      // both turns run, both finish, and both subscribers see both
      const deadline = Date.now() + 25_000;
      while (Date.now() < deadline) {
        const ends = new Set(
          one.events.filter((e) => e.type === "turn_end").map((e) => e.turnId),
        );
        if (ends.has("q1") && ends.has("q2")) break;
        await Bun.sleep(25);
      }
      const ends = one.events
        .filter((e) => e.type === "turn_end")
        .map((e) => e.turnId);
      expect(ends).toContain("q1");
      expect(ends).toContain("q2");
      // serialised: q1's turn_end lands before q2's first event
      const firstQ2 = one.events.findIndex(
        (e) => e.type === "event" && e.turnId === "q2",
      );
      const endQ1 = one.events.findIndex(
        (e) => e.type === "turn_end" && e.turnId === "q1",
      );
      expect(endQ1).toBeGreaterThanOrEqual(0);
      expect(firstQ2).toBeGreaterThan(endQ1);

      // the transcript has both user messages, in the order they were asked
      db.closeAll();
      const users = db
        .allMessages(session.id)
        .filter((m: { role: string }) => m.role === "user");
      expect(users.map((m: { content: string }) => m.content)).toEqual([
        "first",
        "second",
      ]);

      one.link.sock.destroy();
      two.link.sock.destroy();
      db.closeAll();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);
});

describe("owner control helpers", () => {
  test("a turn keeps running when the window that asked for it exits", async () => {
    // Exiting a window must not cancel work: the turn runs on the owner and its
    // rows still land. (The bug this pins: a client that closed mid-turn used to
    // tear the session down under a live turn.)
    const fake = startFakeProvider("text");
    try {
      await startOwner();
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      const db = await import("../src/store/db.ts");
      const session = db.createSession(work, "test-model");
      const provider = {
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      };

      const asker = await connectWithEvents();
      const res = (await asker.link.request(
        {
          method: "turn",
          turnId: "gone1",
          sessionId: session.id,
          text: "keep going",
          provider,
        },
        10_000,
      )) as { ok?: boolean };
      expect(res.ok).toBe(true);

      // the window exits right away, before the turn finishes
      asker.link.sock.destroy();

      // the turn still completes on the daemon and its rows land
      const deadline = Date.now() + 20_000;
      while (Date.now() < deadline) {
        db.closeAll();
        const msgs = db.allMessages(session.id);
        if (msgs.some((m: { role: string }) => m.role === "assistant")) break;
        await Bun.sleep(50);
      }
      db.closeAll();
      const msgs = db.allMessages(session.id);
      expect(msgs.map((m: { role: string }) => m.role)).toEqual([
        "user",
        "assistant",
      ]);
      expect(msgs[1].content).toContain(FAKE_TEXT_REPLY);

      // and the owner is still alive and serving (it did not exit with its only client)
      const ping = await connectOwner();
      const pong = (await ping?.request({ method: "ping" }, 2_000)) as
        { ok?: boolean } | undefined;
      expect(pong?.ok).toBe(true);
      ping?.sock.destroy();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);

  test("a subscriber's link dying is reported, so the window can reconnect", async () => {
    await startOwner();
    process.env.FOX_AGENT_HOME = home;
    process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
    const db = await import("../src/store/db.ts");
    const session = db.createSession(work, "test-model");
    const { subscribeSession, closeOwner } =
      await import("../src/owner/client.ts");

    let closed = 0;
    const off = await subscribeSession(session.id, () => {}, sockPath, {
      onLinkClosed: () => closed++,
    });
    // the daemon goes away: the subscription must REPORT it, never go silent
    daemon!.kill("SIGKILL");
    const deadline = Date.now() + 5_000;
    while (Date.now() < deadline && closed === 0) await Bun.sleep(25);
    expect(closed).toBe(1);

    off();
    closeOwner();
    db.closeAll();
  }, 60_000);

  test("steer, peek, running and sessionEnd go over the wire", async () => {
    await startOwner();
    process.env.FOX_AGENT_HOME = home;
    process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
    const db = await import("../src/store/db.ts");
    const session = db.createSession(work, "test-model");
    const {
      steerRemote,
      peekRemote,
      runningRemote,
      sessionEndRemote,
      closeOwner,
    } = await import("../src/owner/client.ts");

    // nothing is running and no steers are parked yet
    expect(await runningRemote(session.id, sockPath)).toBe(false);
    expect(await peekRemote(session.id, sockPath)).toEqual([]);

    // a steer parks on the owner's queue (no host attached, so no turn starts)
    expect(await steerRemote(session.id, "parked text", sockPath)).toBe(true);
    expect(await peekRemote(session.id, sockPath)).toEqual(["parked text"]);
    expect(await runningRemote(session.id, sockPath)).toBe(false);

    // any window can take the newest parked steer back (withdraw over the wire)
    const { withdrawRemote } = await import("../src/owner/client.ts");
    expect(await withdrawRemote(session.id, sockPath)).toBe("parked text");
    expect(await peekRemote(session.id, sockPath)).toEqual([]);
    expect(await withdrawRemote(session.id, sockPath)).toBeUndefined();

    // session teardown answers ok and is repeatable across sessions
    expect(await sessionEndRemote(session.id, sockPath)).toBe(true);
    const second = db.createSession(work, "test-model");
    expect(await sessionEndRemote(second.id, sockPath)).toBe(true);

    closeOwner();
    db.closeAll();
  }, 60_000);
});

describe("turn routing", () => {
  test("runTurnRouted sends the turn to the owner", async () => {
    const fake = startFakeProvider("text");
    try {
      await startOwner();
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      const db = await import("../src/store/db.ts");
      const { defaultConfig } = await import("../src/core/config.ts");
      const { runTurnRouted } = await import("../src/owner/route.ts");
      const session = db.createSession(work, "test-model");
      const provider = {
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      };
      const config = defaultConfig({
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      });

      const seen: string[] = [];
      let text = "";
      for await (const ev of runTurnRouted(
        session.id,
        provider,
        "routed hello",
        undefined,
        {
          config,
          source: "owner",
          ownerSockPath: sockPath,
        },
      )) {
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
      expect(msgs.map((m: { role: string }) => m.role)).toEqual([
        "user",
        "assistant",
      ]);
      expect(msgs[1].content).toContain(FAKE_TEXT_REPLY);

      const { closeOwner } = await import("../src/owner/client.ts");
      closeOwner();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);

  test("an injected chat keeps the turn in-process", async () => {
    process.env.FOX_AGENT_HOME = home;
    process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
    const db = await import("../src/store/db.ts");
    const { defaultConfig } = await import("../src/core/config.ts");
    const { runTurnRouted } = await import("../src/owner/route.ts");
    const session = db.createSession(work, "test-model");
    const config = defaultConfig({});
    const provider = {
      baseUrl: "http://127.0.0.1:1",
      apiKey: "test",
      model: "test-model",
      provider: "openai-compatible",
    };
    const chat = async function* () {
      yield { type: "text", delta: "local reply" };
      yield { type: "done", reason: "stop" };
    };
    const seen: string[] = [];
    for await (const ev of runTurnRouted(
      session.id,
      provider,
      "local hello",
      undefined,
      {
        config,
        chat: chat as never,
        registryOverride: new Map(),
        ownerSockPath: join(home, "no-daemon.sock"),
      },
    )) {
      seen.push(ev.type);
    }
    expect(seen).toContain("text");
    expect(seen.at(-1)).toBe("done");
    const msgs = db.allMessages(session.id);
    expect(msgs.some((m: { role: string }) => m.role === "assistant")).toBe(
      true,
    );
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
      const { runTurnRemote, subscribeSession, closeOwner } =
        await import("../src/owner/client.ts");

      const seen: string[] = [];
      let ended = false;
      const off = await subscribeSession(
        session.id,
        (msg) => {
          if (msg.type === "event")
            seen.push((msg.event as { type: string }).type);
          if (msg.type === "turn_end") ended = true;
        },
        sockPath,
      );

      const provider = {
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      };
      for await (const _ev of runTurnRemote(
        sockPath,
        session.id,
        provider,
        "from window one",
        { source: "owner" },
      )) {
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

  test("a steered turn broadcasts with a turnId and ends with turn_end", async () => {
    // Regression: a turn core dispatches from the steer queue (no client-asked
    // turnId) used to broadcast events with NO turnId and never publish
    // turn_end. The TUI's broadcast renderer keyed "am I already rendering this
    // turn?" on falsiness, so `""` re-ran beginTurnRender on every chunk and
    // the transcript arrived as un-assembled blocks; and a turn that threw
    // before `done` left subscribers stuck in "rendering".
    const fake = startFakeProvider("text");
    try {
      await startOwner();
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      const db = await import("../src/store/db.ts");
      const session = db.createSession(work, "test-model");
      const {
        subscribeSession,
        attachRemote,
        steerRemote,
        closeOwner,
      } = await import("../src/owner/client.ts");
      const provider = {
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      };

      const eventTurnIds: unknown[] = [];
      let sawDone = false;
      let endTurnId: unknown = null;
      const off = await subscribeSession(
        session.id,
        (msg) => {
          if (msg.type === "event") {
            eventTurnIds.push(msg.turnId);
            if ((msg.event as { type?: string }).type === "done")
              sawDone = true;
          } else if (msg.type === "turn_end") endTurnId = msg.turnId;
        },
        sockPath,
      );

      // attach a host so the daemon's steer queue dispatches a turn of its own
      expect(await attachRemote(session.id, provider, undefined, sockPath)).toBe(
        true,
      );
      expect(await steerRemote(session.id, "a steered message", sockPath)).toBe(
        true,
      );

      const deadline = Date.now() + 10_000;
      while (Date.now() < deadline && endTurnId === null) await Bun.sleep(25);

      // every broadcast event carried the same non-empty turn id...
      expect(eventTurnIds.length).toBeGreaterThan(0);
      const ids = new Set(eventTurnIds);
      expect(ids.size).toBe(1);
      const [turnId] = [...ids];
      expect(typeof turnId).toBe("string");
      expect((turnId as string).length).toBeGreaterThan(0);
      expect(sawDone).toBe(true);
      // ...and the turn ENDED with turn_end carrying that same id
      expect(endTurnId).toBe(turnId);

      off();
      closeOwner();
      db.closeAll();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);

  test("subscribing seeds the live state, and changes are pushed (no polling)", async () => {
    await startOwner();
    process.env.FOX_AGENT_HOME = home;
    process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
    const db = await import("../src/store/db.ts");
    const session = db.createSession(work, "test-model");
    const { subscribeSession, steerRemote, closeOwner } =
      await import("../src/owner/client.ts");

    // a steer parked before anyone subscribed
    await steerRemote(session.id, "early steer", sockPath);
    const seen: Record<string, unknown>[] = [];
    const off = await subscribeSession(
      session.id,
      (m) => seen.push(m),
      sockPath,
    );
    // the subscribe answer seeds both: nothing to poll for
    expect(seen.some((m) => m.type === "running" && m.running === false)).toBe(
      true,
    );
    expect(
      seen.some(
        (m) =>
          m.type === "steers" &&
          Array.isArray(m.steers) &&
          (m.steers as string[])[0] === "early steer",
      ),
    ).toBe(true);

    // a later steer change is PUSHED to the subscriber
    seen.length = 0;
    await steerRemote(session.id, "second steer", sockPath);
    const deadline = Date.now() + 3_000;
    while (Date.now() < deadline && !seen.some((m) => m.type === "steers"))
      await Bun.sleep(20);
    const pushed = seen.find((m) => m.type === "steers") as
      { steers?: string[] } | undefined;
    expect(pushed?.steers).toEqual(["early steer", "second steer"]);

    off();
    closeOwner();
    db.closeAll();
  }, 60_000);
});

describe("owner reload", () => {
  /** How many owner daemons are running for THIS test's socket path. */
  function ownerProcs(): number {
    return procsMatching(sockPath).length;
  }

  // The in-place swap is execve: win32 has no execve (Bun exposes it and it
  // throws), so the daemon refuses the reload before doing anything. The
  // refusal itself is asserted below; the swap tests are skipped there.
  const WIN = process.platform === "win32";

  test.skipIf(WIN)("force reload swaps in place and the SAME pid answers ping afterwards", async () => {
    await startOwner();
    process.env.FOX_AGENT_HOME = home;
    process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
    const { ownerReload, waitOwnerReload, closeOwner } =
      await import("../src/owner/client.ts");

    const link = await connectOwner();
    const before = (await link!.request({ method: "ping" }, 2_000)) as {
      pid?: number;
    };
    link!.sock.destroy();
    expect(before.pid).toBe(daemon!.pid);

    // `force` because the on-disk entry file is the one the daemon booted from —
    // a real reload follows a rebuild, which changes its size/mtime.
    expect(await ownerReload({ force: true }, sockPath)).toBe(true);
    expect(await waitOwnerReload(sockPath)).toBe(true);

    // execve keeps the PID: the daemon that answers after the reload is the
    // SAME process, now running the code on disk, not a second daemon.
    const after = await connectOwner();
    const pong = (await after!.request({ method: "ping" }, 2_000)) as {
      ok?: boolean;
      pid?: number;
    };
    after!.sock.destroy();
    expect(pong.ok).toBe(true);
    expect(pong.pid).toBe(before.pid);
    expect(ownerProcs()).toBe(1);
    closeOwner();
  }, 60_000);

  test.skipIf(WIN)("reload with no rebuild on disk is a no-op and leaves the daemon alive", async () => {
    await startOwner();
    process.env.FOX_AGENT_HOME = home;
    process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
    const link = await connectOwner();
    const pong = (await link!.request({ method: "reload" }, 3_000)) as {
      ok?: boolean;
      reloaded?: boolean;
    };
    // the build id the daemon booted with is still the one on disk, so the
    // daemon refuses to pay for an exec that would change nothing
    expect(pong).toMatchObject({ ok: true, reloaded: false });
    await Bun.sleep(200);
    const again = (await link!.request({ method: "ping" }, 2_000)) as {
      ok?: boolean;
      pid?: number;
    };
    expect(again.ok).toBe(true);
    expect(again.pid).toBe(daemon!.pid);
    link!.sock.destroy();
  }, 60_000);

  test.skipIf(WIN)("a reload asked while a turn is running is deferred and the owner stays reachable", async () => {
    // The regression: an accepted reload was held back by `maybeSwap` while a
    // turn ran, so no `starting` marker existed yet. The client read that as
    // "nothing in flight", dropped its link and returned null, and the spawn
    // loop could not replace the healthy owner — ending in
    // "no owner daemon to subscribe to" a few seconds later.
    await startOwner();
    process.env.FOX_AGENT_HOME = home;
    process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
    const db = await import("../src/store/db.ts");
    const session = db.createSession(work, "test-model");

    // A provider that accepts the streaming request and never answers: the
    // turn stays active for the rest of the test (activeTurns > 0).
    let hit!: () => void;
    const requested = new Promise<void>((resolve) => {
      hit = resolve;
    });
    const hang = Bun.serve({
      port: 0,
      fetch: () => {
        hit();
        return new Promise<Response>(() => {});
      },
    });
    try {
      const {
        connectOrSpawnOwner,
        waitOwnerReload,
        closeOwner,
      } = await import("../src/owner/client.ts");
      const link = await connectOwner();
      const provider = {
        baseUrl: `http://127.0.0.1:${hang.port}/v1`,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      };
      const started = await link!.request(
        {
          method: "turn",
          turnId: "t-defer",
          sessionId: session.id,
          text: "hi",
          provider,
        },
        5_000,
      );
      expect(started).toMatchObject({ ok: true });
      await requested; // the turn reached the provider → activeTurns is 1

      const res = (await link!.request(
        { method: "reload", force: true },
        5_000,
      )) as { ok?: boolean; reloaded?: boolean; deferred?: boolean };
      expect(res).toMatchObject({ ok: true, reloaded: true, deferred: true });

      // Nothing swapped yet, and the waiter says so at once instead of hanging
      // for RELOAD_WAIT_MS or pretending the old daemon is the new one.
      expect(existsSync(join(home, "owner.reload"))).toBe(false);
      const t0 = Date.now();
      expect(await waitOwnerReload(sockPath)).toBe(false);
      expect(Date.now() - t0).toBeLessThan(2_000);

      // The owner is still usable while its reload is pending.
      const live = await connectOrSpawnOwner(sockPath);
      expect(live).not.toBeNull();
      const pong = (await live!.request({ method: "ping" }, 2_000)) as {
        pid?: number;
      };
      expect(pong.pid).toBe(daemon!.pid);
      expect(ownerProcs()).toBe(1);

      // Ending the turn releases the pending swap: the same pid execs onto the
      // new code and the marker flips to `ready`.
      await link!.request({ method: "abort", sessionId: session.id }, 2_000);
      const deadline = Date.now() + 20_000;
      let swapped = false;
      while (Date.now() < deadline && !swapped) {
        await Bun.sleep(50);
        try {
          const m = JSON.parse(
            readFileSync(join(home, "owner.reload"), "utf8"),
          ) as { phase?: string; pid?: number };
          swapped = m.phase === "ready" && m.pid === daemon!.pid;
        } catch {}
      }
      expect(swapped).toBe(true);
      expect(ownerProcs()).toBe(1);

      link!.sock.destroy();
      closeOwner();
      db.closeAll();
    } finally {
      await hang.stop(true);
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);

  test("a client waits through a reload marker instead of spawning a second daemon", async () => {
    await startOwner();
    process.env.FOX_AGENT_HOME = home;
    process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
    const { connectOrSpawnOwner, closeOwner } =
      await import("../src/owner/client.ts");
    const pid = daemon!.pid;
    const { connectIpc } = await import("../src/core/ipc.ts");

    // Simulate the window inside a swap: the marker says `starting` for a LIVE
    // pid and the socket path is gone (the daemon unlinks it before execve).
    // The client must poll for the same daemon instead of spawning one.
    const bak = `${sockPath}.bak`;
    renameSync(sockPath, bak);
    writeFileSync(
      join(home, "owner.reload"),
      JSON.stringify({ phase: "starting", pid }),
    );
    const pending = connectOrSpawnOwner(sockPath);
    await Bun.sleep(200);
    renameSync(bak, sockPath);
    const link = await pending;
    expect(link).not.toBeNull();
    const pong = (await link!.request({ method: "ping" }, 2_000)) as {
      pid?: number;
    };
    expect(pong.pid).toBe(pid);
    expect(ownerProcs()).toBe(1);
    link!.sock.destroy();
    closeOwner();

    // and the marker `failed` bails out immediately instead of waiting 45 s
    renameSync(sockPath, bak);
    writeFileSync(
      join(home, "owner.reload"),
      JSON.stringify({ phase: "failed", pid }),
    );
    const t0 = Date.now();
    const none = await connectOrSpawnOwner(sockPath);
    expect(none).toBeNull();
    expect(Date.now() - t0).toBeLessThan(5_000);
    renameSync(bak, sockPath);
    expect(await connectIpc(sockPath)).not.toBeNull();
  }, 60_000);

  test("a runTurnRemote stream cut off by a daemon swap ends with an error, not a hang", async () => {
    // A fake owner speaks the minimum protocol: ping, an ACK for `turn`, then
    // the socket dies without ever sending `turn_end` — exactly what the client
    // sees when the owner execve's mid-turn.
    const { createServer } = await import("node:net");
    const fakeSock = join(home, "fake-owner.sock");
    const srv = createServer((sock) => {
      let buf = "";
      sock.on("data", (b: Buffer) => {
        buf += b.toString();
        let i: number;
        while ((i = buf.indexOf("\n")) >= 0) {
          const msg = JSON.parse(buf.slice(0, i)) as {
            id?: number;
            method?: string;
          };
          buf = buf.slice(i + 1);
          if (typeof msg.id !== "number") continue;
          if (msg.method === "ping") {
            sock.write(
              JSON.stringify({
                id: msg.id,
                result: { ok: true, pid: process.pid, proto: 1 },
              }) + "\n",
            );
          } else if (msg.method === "turn") {
            sock.write(
              JSON.stringify({ id: msg.id, result: { ok: true, proto: 1 } }) +
                "\n",
            );
            // the swap: connection dies with the turn in flight
            setTimeout(() => sock.destroy(), 50);
          }
        }
      });
    });
    await new Promise<void>((resolve) => srv.listen(fakeSock, resolve));
    try {
      const { runTurnRemote, closeOwner } =
        await import("../src/owner/client.ts");
      const provider = {
        baseUrl: "http://127.0.0.1:1",
        apiKey: "x",
        model: "m",
        provider: "openai-compatible",
      };
      let err: Error | null = null;
      try {
        for await (const _ev of runTurnRemote(
          fakeSock,
          "sess-1",
          provider,
          "hi",
        )) {
          // nothing: the fake never sends an event
        }
      } catch (e) {
        err = e as Error;
      }
      expect(err?.message).toContain("restarted mid-turn");
      closeOwner();
    } finally {
      srv.close();
      if (existsSync(fakeSock)) rmSync(fakeSock, { force: true });
    }
  }, 30_000);

  test("a tool's question crosses the owner link to the client's UiBridge", async () => {
    // The regression: with turns routed to the owner daemon, `ctx.ui` was
    // undefined inside the daemon, so the `question` tool reported "headless
    // run" even while a TUI was attached. The daemon now asks the client over
    // the link, and the client answers with the bridge it registered.
    const fake = startFakeProvider("question");
    try {
      await startOwner();
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      const db = await import("../src/store/db.ts");
      const { defaultConfig } = await import("../src/core/config.ts");
      const { runTurnRouted } = await import("../src/owner/route.ts");
      const { registerUiBridge, closeOwner } =
        await import("../src/owner/client.ts");
      const session = db.createSession(work, "test-model");
      const provider = {
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      };
      const config = defaultConfig({
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      });

      const asked: string[] = [];
      const bridge = {
        select: async () => "alpha",
        input: async () => "typed",
        wizard: async (title: string) => {
          asked.push(title);
          return { pick: "beta" };
        },
      };
      // The bridge lives in THIS process; the daemon asks for it over the link.
      registerUiBridge(session.id, bridge);

      const events = [];
      for await (const ev of runTurnRouted(
        session.id,
        provider,
        "ask me",
        undefined,
        {
          config,
          source: "owner",
          ownerSockPath: sockPath,
          ui: bridge,
        },
      )) {
        events.push(ev);
      }
      // the daemon ran the `question` tool, which asked THIS process's wizard
      expect(asked).toEqual(["fake question"]);
      const te = events.find(
        (e): e is Extract<typeof e, { type: "tool_end" }> =>
          e.type === "tool_end",
      );
      expect(te?.output).toContain("pick: beta");
      expect(events.at(-1)?.type).toBe("done");
      registerUiBridge(session.id, undefined);
      closeOwner();
      db.closeAll();
    } finally {
      fake.stop();
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 60_000);
});
