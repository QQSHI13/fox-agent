import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  attachHost,
  backgroundCount,
  backgroundEnded,
  backgroundStarted,
  detachHost,
  drainSteer,
  hasSteer,
  isQuiescent,
  notifyTurn,
  peekSteer,
  releaseSteer,
  requeueSteer,
  steer,
  turnRunning,
  waitQuiescent,
} from "../src/loop/steer.ts";
import type { AgentEvent } from "../src/core/events.ts";
import { removeTmp } from "./fixtures/tmp.ts";

/**
 * These tests drive the steer layer through a REAL turn (core runs `runTurnCore`
 * — there is no fake `turn` seam in the host any more). What is under test is
 * exactly the ownership question that broke six times: does text that arrives
 * while nothing is running become a turn, and does it survive every failure
 * path. A scripted `chat` stands in for the provider; everything else (session
 * row, append, lock, event stream) is the real thing.
 */

let dir: string;
let SID: string;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "fox-steer-"));
  process.env.FOX_AGENT_HOME = dir;
  // BOTH: loadConfig reads the global config from FOX_AGENT_CONFIG when set,
  // else ~/.config — setting only the home leaves assertions exposed to the
  // developer's real config (see CLAUDE.md).
  process.env.FOX_AGENT_CONFIG = join(dir, "config.toml");
  const db = await import("../src/store/db.ts");
  SID = db.createSession("/w", "test-model").id;
});

afterEach(async () => {
  releaseSteer(SID);
  const db = await import("../src/store/db.ts");
  db.closeAll(); // release the handle before deleting the file it holds
  removeTmp(dir);
  delete process.env.FOX_AGENT_HOME;
  delete process.env.FOX_AGENT_CONFIG;
});

/** Drain the macrotask the dispatch pump runs on. */
const settle = () => new Promise((r) => setTimeout(r, 5));

/** Poll for an asynchronous outcome instead of guessing a sleep. */
async function waitFor(cond: () => boolean, ms = 5_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline && !cond()) await Bun.sleep(10);
}

const CFG = {
  baseUrl: "http://localhost:9",
  apiKey: "test",
  model: "test-model",
};

/**
 * A host whose scripted chat yields `answer:<text>` and stops.
 *
 * `events` is what the SINK received — the observable proof that a core-run
 * turn reached this client. `started`/`ended` come from the two lifecycle
 * hooks.
 */
function hostThat(
  opts: {
    fail?: boolean;
    hold?: () => Promise<void>;
  } = {},
) {
  const events: AgentEvent[] = [];
  const started: string[] = [];
  const ended: string[] = [];
  return {
    events,
    started,
    ended,
    host: {
      provider: () => CFG as never,
      config: () => undefined,
      chat: async function* () {
        if (opts.fail) throw new Error("provider down");
        yield { type: "text", delta: "answer" } as const;
        if (opts.hold) await opts.hold();
        yield { type: "done", reason: "stop" } as const;
      } as never,
      onTurnStart: (text: string) => started.push(text),
      onTurnEnd: (reason: string) => ended.push(reason),
      sink: (ev: AgentEvent) => {
        events.push(ev);
      },
    },
  };
}

describe("steer: core owns the turn", () => {
  test("a steer with nothing running starts a turn", async () => {
    const { host, events } = hostThat();
    attachHost(SID, host);
    steer(SID, "job finished");
    expect(hasSteer(SID)).toBe(true); // queued synchronously, not lost
    await waitFor(() => events.some((e) => e.type === "done"));
    // the sink saw a complete turn: the user line, the reply, the done
    // (a `step` event opens each loop iteration; the exact tail is what matters)
    expect(events.map((e) => e.type)).toEqual([
      "user",
      "step",
      "text",
      "assistant",
      "done",
    ]);
    expect(peekSteer(SID)).toEqual([]); // claimed by the turn
  });

  test("several steers before the pump coalesce into one turn, in order", async () => {
    const { host, started } = hostThat();
    attachHost(SID, host);
    steer(SID, "one");
    steer(SID, "two");
    await waitFor(() => started.length > 0);
    expect(started).toEqual(["one\ntwo"]);
  });

  test("a steer while a turn runs is delivered INTO that turn at its step boundary", async () => {
    // Mid-turn steering is not a second turn: the running loop drains the queue
    // at the next step boundary (turn.ts) and emits a `steered` event. So the
    // user's text is answered in the SAME turn, in order, and never interleaved.
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const { host, started, events } = hostThat({ hold: () => held });
    attachHost(SID, host);
    steer(SID, "first");
    await waitFor(
      () => started.length === 1 && events.some((e) => e.type === "text"),
    );
    // the turn is now running; this must be absorbed, not dispatched
    steer(SID, "second");
    await settle();
    expect(started).toEqual(["first"]);
    release();
    await waitFor(() => !turnRunning(SID));
    // one turn, one onTurnStart, and the steer surfaced as a `steered` event
    expect(started).toEqual(["first"]);
    expect(events.filter((e) => e.type === "steered")).toHaveLength(1);
    // the steered text is now a real user message in the session
    const db = await import("../src/store/db.ts");
    // the steer lands as its own user row at the next step: user, reply, user, reply
    expect(db.allMessages(SID).map((m: { role: string }) => m.role)).toEqual([
      "user",
      "assistant",
      "user",
      "assistant",
    ]);
  });

  test("the regression: a steer arriving just as a turn ends still becomes a turn", async () => {
    const { host, started } = hostThat();
    attachHost(SID, host);
    steer(SID, "during");
    await waitFor(() => started.length === 1 && !turnRunning(SID));
    // the turn ended; this is the window that stranded messages: the turn's
    // final peeks had already run, so nothing was left to consume it
    steer(SID, "after the last step");
    await waitFor(() => started.length === 2);
    expect(started).toEqual(["during", "after the last step"]);
  });

  test("a steer with no host attached stays queued, and attaching one dispatches it", async () => {
    steer(SID, "early");
    await settle();
    expect(hasSteer(SID)).toBe(true); // nowhere to render it: kept, not dropped
    const { host, started } = hostThat();
    attachHost(SID, host);
    await waitFor(() => started.length > 0);
    expect(started).toEqual(["early"]);
  });

  test("a turn that fails to start requeues the text instead of losing it", async () => {
    // A delivery failure is runTurnCore THROWING (the provider's own errors are
    // caught inside the loop and end as `done(error …)`). The cheapest real
    // throw is a session that does not exist: turnBody rejects before work.
    const missing = "no-such-session";
    const { host, started, ended } = hostThat();
    attachHost(missing, host);
    steer(missing, "keep me");
    await waitFor(() => ended.length > 0);
    expect(started).toEqual(["keep me"]);
    expect(peekSteer(missing)).toEqual(["keep me"]); // put back
    expect(ended).toEqual(["error"]);
    // and it does not spin: the session is blocked until something changes
    await settle();
    expect(peekSteer(missing)).toEqual(["keep me"]);
    expect(ended.length).toBe(1);
    // a new message clears the block and retries with the whole queue intact
    steer(missing, "try again");
    await waitFor(() => ended.length === 2);
    expect(peekSteer(missing)).toEqual(["keep me", "try again"]);
    releaseSteer(missing);
  });

  test("detaching the host stops dispatch but keeps the queue", async () => {
    const { host, started } = hostThat();
    attachHost(SID, host);
    detachHost(SID);
    steer(SID, "queued while detached");
    await settle();
    expect(started).toEqual([]);
    expect(peekSteer(SID)).toEqual(["queued while detached"]);
  });
});

describe("steer: quiescence", () => {
  test("idle, empty and unqueued is quiescent", () => {
    expect(isQuiescent(SID)).toBe(true);
  });

  test("a queued steer is not quiescent", () => {
    steer(SID, "pending");
    expect(isQuiescent(SID)).toBe(false);
    drainSteer(SID);
    expect(isQuiescent(SID)).toBe(true);
  });

  test("a live background job is not quiescent until it ends", async () => {
    backgroundStarted(SID);
    expect(backgroundCount(SID)).toBe(1);
    expect(isQuiescent(SID)).toBe(false);
    backgroundEnded(SID);
    expect(backgroundCount(SID)).toBe(0);
    expect(isQuiescent(SID)).toBe(true);
  });

  test("waitQuiescent resolves when the last background job ends", async () => {
    backgroundStarted(SID);
    backgroundStarted(SID);
    let done = false;
    const p = waitQuiescent(SID).then(() => (done = true));
    await settle();
    expect(done).toBe(false);
    backgroundEnded(SID);
    await settle();
    expect(done).toBe(false); // one job still live
    backgroundEnded(SID);
    await p;
    expect(done).toBe(true);
  });

  test("waitQuiescent resolves immediately when already idle", async () => {
    await waitQuiescent(SID); // would hang the test if it did not
    expect(isQuiescent(SID)).toBe(true);
  });

  test("a steered turn keeps the session non-quiescent until it finishes", async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const { host, events } = hostThat({ hold: () => held });
    attachHost(SID, host);
    steer(SID, "work");
    await waitFor(() => turnRunning(SID));
    expect(turnRunning(SID)).toBe(true);
    expect(isQuiescent(SID)).toBe(false);
    let done = false;
    const p = waitQuiescent(SID).then(() => (done = true));
    release();
    await p;
    expect(done).toBe(true);
    await waitFor(() => events.some((e) => e.type === "done"));
    expect(turnRunning(SID)).toBe(false);
  });
});

describe("steer: queue primitives", () => {
  test("requeueSteer puts text at the front, oldest first", () => {
    steer(SID, "later");
    requeueSteer(SID, ["first", "second"]);
    expect(peekSteer(SID)).toEqual(["first", "second", "later"]);
  });

  test("releaseSteer returns undelivered text rather than discarding it", () => {
    steer(SID, "unsent");
    expect(releaseSteer(SID)).toEqual(["unsent"]);
    expect(peekSteer(SID)).toEqual([]);
  });
});

describe("steer: wakes (a landed result needs a turn)", () => {
  // The auto-background completion bug: the result row landed in the
  // transcript and nothing ever scheduled the turn that reads it. The fix is
  // the wake — a queue entry carrying no text, only the landed message's id,
  // riding the same pump/dispatch machinery as a steer.
  //
  // A wake is observable in the STORE now that core runs the turn: the
  // continuation appends NO user node and its assistant row's parent_id is the
  // landed message it answers.
  async function landedMessage(text = "landed work result"): Promise<string> {
    const db = await import("../src/store/db.ts");
    return db.appendMessage(SID, {
      role: "user",
      content: text,
      tokens: 4,
      parent_id: null,
    }).id;
  }

  test("a wake with nothing running starts a continuation turn with no user node", async () => {
    const db = await import("../src/store/db.ts");
    const landed = await landedMessage();
    const { host, events, started } = hostThat();
    attachHost(SID, host);
    notifyTurn(SID, landed);
    expect(isQuiescent(SID)).toBe(false); // a pending wake is not idle
    await waitFor(() => events.some((e) => e.type === "done"));
    expect(started).toEqual([""]); // no user text to deliver
    // no duplicate user row: the landed message is all the user side says
    const msgs = db.allMessages(SID);
    expect(
      msgs.filter((m: { role: string }) => m.role === "user"),
    ).toHaveLength(1);
    // and the reply answers the landed message
    const reply = msgs.find((m: { role: string }) => m.role === "assistant") as
      { parent_id: string } | undefined;
    expect(reply?.parent_id).toBe(landed);
    expect(isQuiescent(SID)).toBe(true);
  });

  test("a wake arriving while a turn runs is absorbed at the step boundary, not a second turn", async () => {
    // Same rule as a steer: the running loop drains wakes at its next step and
    // only moves the chain parent. No new user node, no second turn.
    const landed = await landedMessage();
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const { host, started } = hostThat({ hold: () => held });
    attachHost(SID, host);
    steer(SID, "first");
    await waitFor(() => started.length === 1);
    expect(started).toEqual(["first"]);
    notifyTurn(SID, landed);
    await settle();
    expect(started).toEqual(["first"]); // no second turn while one is running
    release();
    await waitFor(() => !turnRunning(SID));
    expect(started).toEqual(["first"]); // still ONE turn
    const db = await import("../src/store/db.ts");
    const msgs = db.allMessages(SID);
    // the wake appended no user node (only "first" plus the landed message)
    expect(
      msgs.filter((m: { role: string }) => m.role === "user"),
    ).toHaveLength(2);
    // and a reply answers the landed message
    expect(
      msgs.some((m: { parent_id: string | null }) => m.parent_id === landed),
    ).toBe(true);
  });

  test("a wake turn that cannot start requeues the wake and does not spin", async () => {
    // The failure path is a THROW (no session), same as the steer case: the
    // wake must come back, not vanish, and the block must stop a spin.
    const missing = "no-such-session";
    const { host, started, ended } = hostThat();
    attachHost(missing, host);
    notifyTurn(missing, "msg-3");
    await waitFor(() => ended.length > 0);
    expect(started).toEqual([""]);
    expect(isQuiescent(missing)).toBe(false); // put back, not dropped
    await settle();
    expect(ended.length).toBe(1); // blocked: no spin
    // a new steer clears the block; the wake rides the retry turn
    steer(missing, "retry");
    await waitFor(() => ended.length === 2);
    expect(started).toEqual(["", "retry"]);
    releaseSteer(missing);
  });

  test("a wake with no host attached stays queued until one attaches", async () => {
    const db = await import("../src/store/db.ts");
    const landed = await landedMessage();
    notifyTurn(SID, landed);
    await settle();
    expect(isQuiescent(SID)).toBe(false); // kept, not dropped
    const { host, events } = hostThat();
    attachHost(SID, host);
    await waitFor(() => events.some((e) => e.type === "done"));
    const reply = db
      .allMessages(SID)
      .find((m: { role: string }) => m.role === "assistant") as
      { parent_id: string } | undefined;
    expect(reply?.parent_id).toBe(landed);
  });
});

// Phase 2's precondition: the state is an OWNER's, not module globals, so two
// owners (a daemon plus an in-process default, or two tests) cannot see each
// other's queues or turn registry.
describe("steer: state belongs to an owner instance", () => {
  test("two TurnOwners keep separate queues and turn registries", async () => {
    const { TurnOwner, defaultOwner } = await import("../src/loop/steer.ts");
    const other = new TurnOwner();
    const otherSid = `${SID}-other`;
    other.steer(otherSid, "only mine");
    expect(other.peekSteer(otherSid)).toEqual(["only mine"]);
    // the module-level (default) owner never saw it
    expect(defaultOwner.peekSteer(otherSid)).toEqual([]);
    expect(hasSteer(otherSid)).toBe(false);
    // and turn state is separate too
    other.turnStarted(otherSid);
    expect(other.turnRunning(otherSid)).toBe(true);
    expect(turnRunning(otherSid)).toBe(false);
    other.releaseSteer(otherSid);
    expect(other.isQuiescent(otherSid)).toBe(true);
  });
});
