/**
 * Identity of the code a daemon is running, plus the on-disk reload marker the
 * two daemons (MCP pool, session owner) agree on.
 *
 * Both daemons are long-lived and both reload by `execve`-ing their own
 * executable in place (`core/restart.ts`). Two questions follow, and both have
 * exactly one right answer shared by every daemon, so they live here rather
 * than being copy-pasted into each daemon and drifting:
 *
 *  - "is the code on disk different from the code I booted with?" —
 *    `daemonBuildId()`. A reload with an unchanged build id is a no-op
 *    (unless forced): exec'ing onto identical code costs a reconnect and, for
 *    the pool, a full MCP re-handshake, for nothing.
 *  - "is a daemon mid-swap?" — the marker. A client that finds the socket gone
 *    reads it and WAITS for the same daemon to come back instead of spawning a
 *    second one (whose bind would fail, and whose spawn races the reload).
 *
 * The marker file is per daemon (`mcp-pool.reload`, `owner.reload`) because the
 * two reload independently: the pool can swap while the owner stays, and a
 * single marker would make one daemon's client wait on the other's exit.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { selfCommand } from "./selfexec.ts";
import { agentHome } from "./paths.ts";

/** Marker written while a daemon swaps binaries (drain → unlink → execve). */
export type ReloadMarker = {
  phase: "starting" | "ready" | "failed";
  pid: number;
};

/** The marker path a daemon uses: `<agentHome>/<name>.reload`. */
export function reloadMarkerPath(name: string): string {
  return join(agentHome(), `${name}.reload`);
}

export function writeReloadMarker(name: string, m: ReloadMarker): void {
  try {
    writeFileSync(reloadMarkerPath(name), JSON.stringify(m));
  } catch {}
}

export function readReloadMarker(name: string): ReloadMarker | null {
  try {
    const m = JSON.parse(
      readFileSync(reloadMarkerPath(name), "utf8"),
    ) as ReloadMarker;
    return m && typeof m.phase === "string" && typeof m.pid === "number"
      ? m
      : null;
  } catch {
    return null;
  }
}

/**
 * Identity of the code this process is running, from the file it was loaded
 * from: the executable itself when compiled, the entry file from source. A
 * rebuilt binary changes size/mtime, which is what a reload compares.
 */
export function daemonBuildId(): string {
  try {
    const { command, args } = selfCommand();
    if (!args.length) {
      // Compiled: the executable IS the code.
      const st = statSync(command);
      return `${st.size}-${Math.trunc(st.mtimeMs)}`;
    }
    // From source the daemon loads many files, not just the entry: using the
    // entry's stat alone missed every edit outside cli.ts, so a dev `/reload`
    // silently did nothing. The newest mtime + total size across src/ is the
    // honest identity of the code the daemon would load next.
    const dir = dirname(args[0]!);
    let newest = 0;
    let total = 0;
    for (const f of readdirSync(dir, { recursive: true }) as string[]) {
      if (!f.endsWith(".ts")) continue;
      try {
        const st = statSync(join(dir, f));
        if (st.mtimeMs > newest) newest = st.mtimeMs;
        total += st.size;
      } catch {}
    }
    return `${total}-${Math.trunc(newest)}`;
  } catch {
    return "unknown";
  }
}
