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
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { agentHome } from "../core/paths.ts";

export interface InflightTurn {
  sessionId: string;
  turnId: string;
  text: string;
  startedAt: number;
  source?: string;
}

const dir = () => join(agentHome(), "inflight");
const safe = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, "_");
const file = (sessionId: string) => join(dir(), `${safe(sessionId)}.json`);

export function recordInflight(turn: InflightTurn): void {
  try {
    mkdirSync(dir(), { recursive: true });
    const tmp = `${file(turn.sessionId)}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(turn));
    renameSync(tmp, file(turn.sessionId));
  } catch {}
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
