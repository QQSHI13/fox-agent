/**
 * Durable record of turns that are in flight on the owner daemon.
 *
 * A turn's state (steer queue, attached host, AbortController) is process
 * memory, so a reload (`execve`) or a crash used to lose whatever was running
 * mid-step: the transcript kept the rows already appended and the session went
 * quietly idle. One small JSON file per session — written when a turn starts,
 * removed when it ends — lets the next daemon boot resume it: resume the last
 * message as a continuation turn, so the session keeps running until someone
 * interrupts it or it finishes.
 *
 * The marker is advisory: a stale file whose turn already finished (a crash
 * between the transcript commit and the unlink) costs one harmless continuation
 * turn, never data.
 */
import {
  chmodSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { agentHome } from "../core/paths.ts";

export interface InflightTurn {
  sessionId: string;
  turnId: string;
  text: string;
  startedAt: number;
  source?: string;
}

/** One turn waiting behind a busy session, durable across a daemon restart. */
export interface QueuedTurn {
  sessionId: string;
  turnId: string;
  text: string;
  /** the wire `msg` the client sent — provider, config, media, ui flag */
  msg: Record<string, unknown>;
}

const dir = () => join(agentHome(), "inflight");
const queueDir = () => join(dir(), "queue");
const steerDir = () => join(dir(), "steer");
const safe = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, "_");
const file = (sessionId: string) => join(dir(), `${safe(sessionId)}.json`);
const queueFile = (sessionId: string) =>
  join(queueDir(), `${safe(sessionId)}.json`);
const steerFile = (sessionId: string) =>
  join(steerDir(), `${safe(sessionId)}.json`);

/**
 * 0600 file in a 0700 directory: the queue marker holds the whole wire `msg`
 * (provider config incl. apiKey) and the inflight marker holds the user's
 * prompt text. The default umask made both world-readable — the same reason
 * config.toml is written 0600.
 */
function writeJson(path: string, text: string): void {
  try {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    const tmp = `${path}.${process.pid}.tmp`;
    writeFileSync(tmp, text, { mode: 0o600 });
    renameSync(tmp, path);
    // mode only applies at CREATE, so repair a marker an older version wrote
    try {
      chmodSync(path, 0o600);
    } catch {}
  } catch {}
}

export function recordInflight(turn: InflightTurn): void {
  writeJson(file(turn.sessionId), JSON.stringify(turn));
}

export function clearInflight(sessionId: string): void {
  try {
    rmSync(file(sessionId), { force: true });
  } catch {}
}

export function inflightTurns(): InflightTurn[] {
  try {
    const out: InflightTurn[] = [];
    for (const f of readdirSync(dir())) {
      if (!f.endsWith(".json")) continue;
      try {
        const t = JSON.parse(readFileSync(join(dir(), f), "utf8")) as InflightTurn;
        if (t && typeof t.sessionId === "string") out.push(t);
      } catch {}
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * A turn queued behind a busy session is process memory only, so a daemon that
 * died between the two turns used to drop the waiting message silently. One
 * file per session holding the whole queue fixes that: the next boot replays
 * it after the resumed turn, in order.
 */
export function recordQueue(sessionId: string, turns: QueuedTurn[]): void {
  if (!turns.length) {
    clearQueue(sessionId);
    return;
  }
  writeJson(queueFile(sessionId), JSON.stringify(turns));
}

export function clearQueue(sessionId: string): void {
  try {
    rmSync(queueFile(sessionId), { force: true });
  } catch {}
}

export function queuedTurns(): QueuedTurn[] {
  try {
    const out: QueuedTurn[] = [];
    for (const f of readdirSync(queueDir())) {
      if (!f.endsWith(".json")) continue;
      try {
        const list = JSON.parse(
          readFileSync(join(queueDir(), f), "utf8"),
        ) as QueuedTurn[];
        if (Array.isArray(list)) for (const t of list) if (t && typeof t.sessionId === "string") out.push(t);
      } catch {}
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Steered text — queue-jumping input for a RUNNING turn — lives in the owner's
 * TurnOwner, which is process memory. A restart dropped whatever the user had
 * watched arrive in the dock: the turn they were steering kept going without
 * it, and the message was gone. One file per session holding the pending
 * steers; the boot sweep puts them back before the session is pumped.
 */
export function recordSteers(sessionId: string, steers: string[]): void {
  if (!steers.length) {
    clearSteers(sessionId);
    return;
  }
  writeJson(steerFile(sessionId), JSON.stringify({ sessionId, steers }));
}

export function clearSteers(sessionId: string): void {
  try {
    rmSync(steerFile(sessionId), { force: true });
  } catch {}
}

export interface DurableSteer {
  sessionId: string;
  text: string;
}

export function durableSteers(): DurableSteer[] {
  try {
    const out: DurableSteer[] = [];
    for (const f of readdirSync(steerDir())) {
      if (!f.endsWith(".json")) continue;
      try {
        const parsed = JSON.parse(
          readFileSync(join(steerDir(), f), "utf8"),
        ) as { sessionId?: unknown; steers?: unknown };
        if (typeof parsed?.sessionId !== "string") continue;
        if (!Array.isArray(parsed.steers)) continue;
        for (const text of parsed.steers)
          if (typeof text === "string")
            out.push({ sessionId: parsed.sessionId, text });
      } catch {}
    }
    return out;
  } catch {
    return [];
  }
}
