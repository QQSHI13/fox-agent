/**
 * Process helpers for tests, portable to win32.
 *
 * The suites reach for `ps`, `pgrep`, `pkill`, `kill -0`, `sleep` and `mkfifo`
 * — none of which exist on Windows. Each helper here keeps the POSIX command on
 * unix and answers the same question another way on win32:
 *
 * - listing: `ps -ww -eo args` there; `Get-CimInstance Win32_Process` here
 *   (the WQL Name filter matters — an unfiltered query takes ~14 s on a busy
 *   machine, a filtered one ~1.4 s).
 * - killing by pattern: `pkill -f` there; `taskkill /F /PID` per match here.
 * - liveness: `process.kill(pid, 0)` — portable, so no `kill -0` spawn.
 * - sleeping: a bun `setTimeout` child here, `sleep` there.
 */
export const IS_WIN = process.platform === "win32";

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
    "Name LIKE 'bun%' OR Name LIKE 'node%' OR Name LIKE 'python%' OR Name LIKE 'sh%'";
  const p = Bun.spawnSync(
    [
      "powershell.exe",
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `Get-CimInstance Win32_Process -Filter "${filter}" | ForEach-Object { "$($_.ProcessId)\`t$($_.CommandLine)" }`,
    ],
    { stdout: "pipe", stderr: "pipe" },
  );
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
    if (pid === process.pid) continue;
    Bun.spawnSync(["taskkill", "/F", "/PID", String(pid)], {
      stdout: "ignore",
      stderr: "ignore",
    });
  }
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
