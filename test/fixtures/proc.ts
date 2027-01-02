/**
 * Process helpers for tests, portable to win32.
 *
 * The suites reach for `ps`, `pgrep`, `pkill`, `kill -0`, `sleep` and `mkfifo`
 * — none of which exist on Windows. Each helper here keeps the POSIX command on
 * unix and answers the same question another way on win32.
 *
 * Two rules on Windows, both learned the hard way:
 * - PowerShell and taskkill are addressed by ABSOLUTE path (`winsys.ts`), never
 *   by bare name. A bare name resolves through PATH, and a PATH that names a
 *   non-existent directory makes Bun throw `Executable not found in $PATH` for
 *   every bare-name spawn — which is exactly what happened to the cleanup hook.
 * - Listing walks Win32_Process with a WQL Name filter (~1.4 s). That is far
 *   too slow to run in every afterEach for daemons we can shut down over their
 *   own socket instead — see `owner.ts` for that. Use `killProcs` only for
 *   stray fixture processes that have no socket.
 */
import { winSystemExe, windowsPowerShellPath } from "../../src/core/winsys.ts";

export const IS_WIN = process.platform === "win32";

const PS_EXE = windowsPowerShellPath();
const TASKKILL = winSystemExe("taskkill.exe");

/** Arguments that make a process sleep for `seconds` on this platform. */
export function sleepArgv(seconds: number): string[] {
  if (!IS_WIN) return ["sleep", String(seconds)];
  return [process.execPath, "-e", `setTimeout(() => {}, ${seconds * 1000})`];
}

/** Every process whose command line contains `needle`. */
export function procsMatching(needle: string): { pid: number; cmd: string }[] {
  if (!IS_WIN) {
    const p = Bun.spawnSync(["ps", "-ww", "-eo", "pid,args"], {
      stdout: "pipe",
      stderr: "pipe",
    });
    return p.stdout
      .toString()
      .split("\n")
      .slice(1)
      .map((l) => l.trim())
      .filter((l) => l.includes(needle))
      .map((l) => {
        const [pid, ...rest] = l.split(/\s+/);
        return { pid: Number(pid), cmd: rest.join(" ") };
      });
  }
  // Only the runtimes a test fixture can be: a WQL Name filter is what keeps
  // this fast (unfiltered Win32_Process is ~14 s on a busy machine).
  const filter =
    "Name LIKE 'bun%' OR Name LIKE 'node%' OR Name LIKE 'python%' OR Name LIKE 'sh%' OR Name LIKE 'fox%'";
  const p = Bun.spawnSync(
    [
      PS_EXE,
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `Get-CimInstance Win32_Process -Filter "${filter}" | ForEach-Object { "$($_.ProcessId)\`t$($_.CommandLine)" }`,
    ],
    { stdout: "pipe", stderr: "pipe" },
  );
  if (p.exitCode !== 0) return [];
  return p.stdout
    .toString()
    .split("\n")
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf("\t");
      return { pid: Number(l.slice(0, i)), cmd: l.slice(i + 1) };
    })
    .filter((r) => Number.isFinite(r.pid) && r.cmd.includes(needle));
}

/** How many processes match `needle`. */
export function countProcs(needle: string): number {
  return procsMatching(needle).length;
}

/** Kill every process matching `needle` (best effort). */
export function killProcs(needle: string): void {
  if (!IS_WIN) {
    Bun.spawnSync(["pkill", "-f", needle]);
    return;
  }
  for (const { pid } of procsMatching(needle)) {
    killPid(pid);
  }
}

/** Kill a pid and its whole tree without going through PATH. */
export function killPid(pid: number): void {
  if (!pid || pid === process.pid) return;
  try {
    if (IS_WIN) {
      Bun.spawnSync([TASKKILL, "/F", "/T", "/PID", String(pid)], {
        stdout: "ignore",
        stderr: "ignore",
      });
    } else {
      process.kill(pid, "SIGKILL");
    }
  } catch {}
}

/** Is this pid still running? `process.kill(pid, 0)` is a signal-free probe. */
export function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Does this platform have the given unix utility? (false on win32) */
export function hasUnixTool(name: string): boolean {
  if (IS_WIN) return false;
  return Bun.spawnSync(["sh", "-c", `command -v ${name}`]).exitCode === 0;
}
