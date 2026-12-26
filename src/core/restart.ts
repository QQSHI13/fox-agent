/**
 * Replace this process with a freshly started fox-agent, IN PLACE.
 *
 * `execve` keeps the PID, the file descriptors and the terminal session, so a
 * restart is invisible to the shell that launched us — no child to reap, no
 * "to resume: fox -c …" needed, and the prompt does not come back in between.
 * Verified: pid 1895529 exec'd to itself and stayed 1895529, with argv and env
 * delivered intact.
 *
 * Why this exists at all: a rebuilt binary does nothing for a process that is
 * already running. The old inode stays mapped until exit, so an upgraded fox
 * keeps executing the code it started with until the user quits and reopens —
 * and the same is true of a source-tree edit. Re-exec is the only way to pick
 * up new code without losing the session.
 *
 * The one caller-visible requirement is the argv: a bare relaunch would land in
 * a NEW session, so the caller passes the session to resume and we rebuild the
 * command around it (`-c <id>`), keeping every other flag the user launched
 * with (a `--config` override must survive, or the restarted process reads a
 * different file).
 */
import { selfCommand } from "./selfexec.ts";

/**
 * The internal argv flag that starts the shared MCP pool daemon.
 *
 * Defined HERE rather than in `mcp/pool.ts` because the daemon argv is built
 * here and `pool.ts` imports this module; the other direction would be a
 * cycle (restart -> pool -> restart). `pool.ts` re-exports it so its existing
 * importers are unaffected.
 */
export const POOL_FLAG = "--mcp-pool";

/**
 * The internal argv flag that starts the session OWNER daemon.
 *
 * Same reasoning as POOL_FLAG: defined here because `ownerDaemonArgv` below
 * builds the reload argv, and `owner/daemon.ts` re-exports it so the spawner
 * and the reload cannot disagree about the flag.
 */
export const OWNER_FLAG = "--owner-daemon";

/** Flags that select a session. Dropped before the resume selector is added. */
const SESSION_FLAGS = new Set(["-c", "--continue"]);

/**
 * The argv that relaunches this fox-agent on `sessionId`.
 *
 * Keeps the user's original flags, drops any existing session selector, and
 * appends exactly one `-c <sessionId>`.
 *
 * The user's arguments always start at index 2, in BOTH run modes, because
 * `process.argv[1]` is the program entry either way:
 *
 *   compiled  ["bun", "/$bunfs/root/fox", "--foo"]   → ["--foo"]
 *   source    ["/…/bun", "/…/src/cli.ts", "--foo"]   → ["--foo"]
 *
 * This used to slice `1 + self.args.length`, which is right from source (two
 * program items) and off by one in a compiled binary (`self.args` is empty, so
 * the virtual `/$bunfs/root/fox` path counted as a user argument). The relaunch
 * then passed that path positionally and fox reported
 * `unknown command '/$bunfs/root/fox'`.
 */
export function restartArgv(sessionId: string): {
  command: string;
  args: string[];
} {
  return restartArgvFrom(process.argv, selfCommand(), sessionId);
}

/**
 * The argv that relaunches this fox-agent as the shared MCP pool daemon.
 *
 * Daemon-shaped, not session-shaped: NO `-c <id>` — the daemon owns no session,
 * and a session selector would make it resume one (or fail outright). The
 * socket path is the only argument it takes. Built from `selfCommand()` so both
 * run modes (compiled binary, from-source bun + cli.ts) work.
 */
export function daemonArgv(sockPath: string): {
  command: string;
  args: string[];
} {
  const self = selfCommand();
  return { command: self.command, args: [...self.args, POOL_FLAG, sockPath] };
}

/**
 * The argv that relaunches this fox-agent as the session OWNER daemon.
 *
 * The same shape as {@link daemonArgv} with the owner's flag: daemon-shaped
 * (no `-c <id>`), socket path only. Used by the owner's in-place reload
 * (`owner/daemon.ts` scheduleReload), which execve's itself with this argv.
 */
export function ownerDaemonArgv(sockPath: string): {
  command: string;
  args: string[];
} {
  const self = selfCommand();
  return { command: self.command, args: [...self.args, OWNER_FLAG, sockPath] };
}

/** The pure half of {@link restartArgv}, so both run modes are testable. */
export function restartArgvFrom(
  argv: readonly string[],
  self: { command: string; args: string[] },
  sessionId: string,
): { command: string; args: string[] } {
  const orig = argv.slice(2);
  const kept: string[] = [];
  for (let i = 0; i < orig.length; i++) {
    const a = orig[i];
    if (SESSION_FLAGS.has(a)) {
      // `-c <id>` consumes its value; a bare `-c` is the end of it
      const next = orig[i + 1];
      if (next !== undefined && !next.startsWith("-")) i++;
      continue;
    }
    kept.push(a);
  }
  return {
    command: self.command,
    args: [...self.args, ...kept, "-c", sessionId],
  };
}

/**
 * Replace this process. Does not return on success.
 *
 * Callers MUST have torn down anything that cannot survive an exec — the
 * terminal ownership redirect (fd 1/2 point at a capture file while the TUI
 * runs), raw mode, and any buffered output. Those are process state, not
 * program state: the new process inherits them and starts out painting into a
 * file. The TUI's teardown does this; a future caller needs to do the same.
 */
export function execRestart(sessionId: string): never {
  const { command, args } = restartArgv(sessionId);
  // `execve` is absent on Windows and on a Bun build without it. Checked rather
  // than assumed: reaching an undefined call here would throw INSIDE the
  // teardown, after the terminal is already gone.
  const execve = process.execve;
  if (typeof execve !== "function")
    throw new Error("restart failed: this platform cannot re-exec");
  execve.call(
    process,
    command,
    [command, ...args],
    process.env as Record<string, string>,
  );
  // execve only returns on failure (a missing binary, a permissions change).
  throw new Error(`restart failed: could not exec ${command}`);
}

/**
 * The host's restart entry point, registered by the front end that can do it.
 *
 * A plugin can contribute the `/restart` COMMAND, but only the host knows how to
 * come down cleanly (dispose paint regions, release the turn lock, hand the
 * terminal back). Same shape as `setRepaintHandler` in plugins/load.ts: the host
 * publishes one function, plugins call it.
 */
let handler: ((sessionId: string) => string | null) | null = null;

export function setRestartHandler(
  fn: ((sessionId: string) => string | null) | null,
): void {
  handler = fn;
}

/** True when this front end can restart itself (the TUI can; a piped run cannot). */
export function canRestart(): boolean {
  return handler !== null;
}

/**
 * Ask the host to restart. Returns null when accepted, or a one-line refusal.
 *
 * The host answers rather than throwing: "a turn is running" is an ordinary
 * answer, and the caller's job is to show it, not to catch it.
 */
export function requestRestart(sessionId: string): string | null {
  if (!handler) return "restart is not available in this front end";
  return handler(sessionId);
}
