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
 * The internal argv flag that starts the session OWNER daemon.
 *
 * Defined HERE because `ownerDaemonArgv` below builds the reload argv, and
 * `owner/daemon.ts` re-exports it so the spawner and the reload cannot
 * disagree about the flag. The daemon owns the turns AND the MCP children, so
 * there is no separate pool flag any more.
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
 * The argv that relaunches this fox-agent as the session OWNER daemon.
 *
 * Daemon-shaped (no `-c <id>`), socket path only. Used by the owner's in-place
 * reload (`owner/daemon.ts` swapNow), which execve's itself with this argv.
 */
export function ownerDaemonArgv(
  sockPath: string,
  configPath?: string,
): {
  command: string;
  args: string[];
} {
  const self = selfCommand();
  return {
    command: self.command,
    args: [
      ...self.args,
      OWNER_FLAG,
      sockPath,
      ...(configPath ? ["--config", configPath] : []),
    ],
  };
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
 * Whether this process can really replace itself with `execve`.
 *
 * `typeof process.execve === "function"` is NOT the probe. On win32 Bun 1.5.0
 * exposes the function and it THROWS the moment it is called ("The feature
 * process.execve is unavailable on the current platform") — plus a Node
 * ExperimentalWarning. The typeof check let that through, so `/restart` tore
 * the whole TUI down and only then found out it could not re-exec, and the
 * owner daemon's reload exited with a `failed` marker instead of declining.
 * The platform is the honest answer: win32 has no execve.
 *
 * `platform` is a parameter so a test can pin the refusal from a unix host.
 */
export function canExecve(platform: string = process.platform): boolean {
  return platform !== "win32" && typeof process.execve === "function";
}

/**
 * Quote one argv token for the platform's shell. Double quotes work in POSIX
 * sh, cmd.exe and PowerShell alike, so the only question is whether the token
 * needs them at all.
 */
function quoteArg(a: string): string {
  if (a === "" || /[\s"'&|<>()^%]/.test(a)) return `"${a}"`;
  return a;
}

/**
 * The command line a user can paste to come back on `sessionId`.
 *
 * Used where the process cannot replace itself (win32 has no execve): the TUI
 * tears down, prints this, and exits — so `/restart` still does its real job
 * (restore the terminal, release the session) instead of leaving the user in a
 * live TUI with a refusal.
 */
export function restartCommandLine(sessionId: string): string {
  const { command, args } = restartArgv(sessionId);
  return [command, ...args].map(quoteArg).join(" ");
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
  // The platform check, not a typeof: see canExecve — on win32 the function is
  // defined and throws when called, so probing with typeof gets past the guard.
  if (!canExecve())
    throw new Error("restart failed: this platform cannot re-exec");
  const execve = process.execve!;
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

/**
 * True when this front end can restart itself (the TUI can; a piped run cannot).
 *
 * A registered host is the whole question. Platform is NOT: a host can always
 * come down cleanly, and whether it can come back in place is `canExecve()` —
 * the caller decides between re-exec and printing the relaunch command.
 */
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
