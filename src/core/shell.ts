/**
 * Which shell the harness actually runs commands in.
 *
 * Never hardcoded. Two things must agree on the answer — the `exec` tool's
 * description (so the model writes syntax the shell understands) and every
 * spawn — and the machine it runs on has no reason to be Linux: macOS ships
 * bash 3.2 at /bin/bash with zsh as the login shell, a minimal container may
 * have /bin/sh and nothing else, and Windows has no /bin at all — its shell is
 * PowerShell (preferred) or `$COMSPEC` (cmd.exe). `$SHELL` is the user's own
 * answer; when it is unset (a service, a CI job, a stripped container) or
 * points at something that is no longer there, fall back down a
 * platform-appropriate chain to a shell that is actually executable.
 *
 * Every spawn goes through `shellArgv()` rather than assuming `-c`: cmd.exe
 * spells a command `/c`, and PowerShell spells it `-Command`. Before this was
 * one function, three spawn sites hardcoded `[shellPath(), "-c", cmd]` and a
 * win32 shell (the literal `/bin/sh` fallback, which does not exist there) made
 * exec, the gateway's shell and the TUI's `!cmd` all fail with ENOENT.
 */
import { accessSync, constants } from "node:fs";
import { basename } from "node:path";

function executable(path: string): boolean {
  if (!path) return false;
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** An absolute path that exists and is executable, or a bare name resolvable on PATH. */
function resolveExecutable(name: string): string | null {
  if (name.includes("/") || name.includes("\\")) {
    return executable(name) ? name : null;
  }
  return Bun.which(name) ?? null;
}

/**
 * Windows has no /bin. $SHELL is normally unset. PowerShell comes BEFORE
 * cmd.exe on purpose: cmd.exe cannot use a UNC directory as its cwd (it
 * prints "UNC paths are not supported. Defaulting to Windows directory" and
 * silently starts in C:\Windows), and a session opened on a UNC path — a
 * \\wsl.localhost share, a network drive — is a normal thing to do. PowerShell
 * accepts a UNC cwd and can `Set-Location` into one. pwsh (PowerShell 7) is
 * preferred to the built-in Windows PowerShell 5.1 only for being newer;
 * both take the same `-Command`. COMSPEC (cmd.exe) is the last resort and is
 * the only entry that may not be a path at all — a bare name can still be
 * resolved through PATH, but a candidate that does not exist is skipped
 * rather than used.
 *
 * Every entry is verified before use, and a bare name is resolved through
 * PATH rather than assumed to be a path. `env` is a parameter so a test can
 * pin the ordering from a non-Windows host.
 */
export function windowsCandidates(
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const list: string[] = [];
  if (env.SHELL) list.push(env.SHELL);
  list.push("pwsh.exe", "powershell.exe");
  if (env.COMSPEC) list.push(env.COMSPEC);
  return list;
}

function candidates(): string[] {
  if (process.platform === "win32") return windowsCandidates();
  const list: string[] = [];
  if (process.env.SHELL) list.push(process.env.SHELL);
  // macOS's login shell first there, /bin/bash first on Linux — zsh is the
  // platform default only on darwin
  list.push(
    ...(process.platform === "darwin"
      ? ["/bin/zsh", "/bin/bash"]
      : ["/bin/bash", "/bin/zsh"]),
  );
  // /bin/sh is the one path POSIX guarantees
  list.push("/bin/sh");
  return list;
}

/** Absolute path of the shell to spawn, always executable where one exists. */
export function shellPath(): string {
  for (const c of candidates()) {
    const hit = resolveExecutable(c);
    if (hit) return hit;
  }
  // POSIX guarantees /bin/sh; Windows has cmd.exe by convention and COMSPEC
  // names it. The last resort is what the OS itself resolves — never an
  // absolute path that claims to exist and does not.
  return process.platform === "win32"
    ? process.env.COMSPEC || "cmd.exe"
    : "/bin/sh";
}

/** Bare name (`zsh`, `bash`, `cmd.exe`) — what the prompt and tool descriptions read best as. */
export function shellName(): string {
  const path = shellPath();
  return basename(path) || path;
}

export type ShellKind = "posix" | "cmd" | "powershell";

/** Which flag spelling a given shell path wants, by its basename. */
export function shellKind(path: string): ShellKind {
  // split on BOTH separators: a test pins a windows path from a linux host, and
  // `basename` on posix would return the whole string for `C:\...\cmd.exe`
  const base = (path.split(/[\\/]/).pop() ?? path)
    .toLowerCase()
    .replace(/\.exe$/, "");
  if (base === "cmd") return "cmd";
  if (base === "powershell" || base === "pwsh") return "powershell";
  return "posix";
}

/**
 * The argv that runs `cmd` in the resolved shell — the ONE place the flag
 * spelling lives, so no spawn site can disagree with the description the model
 * was given. `path` is a parameter so tests can pin a platform without being
 * on it.
 *
 * - POSIX sh/bash/zsh: `-c <cmd>`
 * - cmd.exe: `/d` (skip AutoRun) `/s` (strip outer quotes, quote literally)
 *   `/c <cmd>`
 * - PowerShell: `-NoProfile -NonInteractive -Command <cmd>` — the profile must
 *   not print a banner onto the command's stdout, and `-NonInteractive` keeps a
 *   prompt-for-input from hanging the tool.
 */
export function shellArgv(cmd: string, path = shellPath()): string[] {
  switch (shellKind(path)) {
    case "cmd":
      return [path, "/d", "/s", "/c", cmd];
    case "powershell":
      return [
        path,
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `${PS_PREAMBLE}\n${cmd}`,
      ];
    default:
      return [path, "-c", cmd];
  }
}

/**
 * PowerShell formats tables to the console buffer width, and with no console
 * (pipes, our spawns) that width is 120 columns — a `pwd` on a deep temp path
 * came back as `C:\...\and-on...` with the tail replaced by an ellipsis, so
 * anything parsing the output saw a truncated path. Widening the buffer fixes
 * the rendering; `$PSStyle` (pwsh 7+) also renders progress and tables with
 * SGR colour codes into pipes, so force PlainText. The `$PSStyle` guard is a
 * null check rather than a version test because the variable does not exist on
 * Windows PowerShell 5.1 and an unconditional assignment would throw there.
 *
 * Prepended to every PowerShell command on its own line: a command containing
 * a here-string needs its terminator at column 0, and a newline keeps it. The
 * last statement is still the caller's, so the exit code is unchanged (an
 * explicit `exit 3`, a failed native command → 1, an uncaught throw → 1).
 */
const PS_PREAMBLE =
  "try { $Host.UI.RawUI.BufferSize = New-Object System.Management.Automation.Host.Size(4096, 1000) } catch {}; if ($null -ne $PSStyle) { $PSStyle.OutputRendering = 'PlainText' }";
