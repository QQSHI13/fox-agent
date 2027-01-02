/**
 * Absolute paths to Windows' own executables.
 *
 * Never rely on PATH alone for a system binary: a process started with a
 * stripped or customised PATH (a stripped container env, a caller passing
 * `env` explicitly) fails to find `taskkill.exe` or `powershell.exe` and Bun
 * reports `Executable not found in $PATH` for a binary that is on every
 * Windows install. System32 is always there; `SystemRoot` names where.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";

function system32(): string {
  const root = process.env.SystemRoot || process.env.windir || "C:\\Windows";
  return join(root, "System32");
}

/**
 * `C:\Windows\System32\<name>` on win32 (falls back to the bare name if the
 * file is somehow absent); the bare name itself on every other platform.
 */
export function winSystemExe(name: string): string {
  if (process.platform !== "win32") return name;
  const full = join(system32(), name);
  return existsSync(full) ? full : name;
}

/**
 * PowerShell executable path: `powershell.exe` in
 * `System32\WindowsPowerShell\v1.0` (present on every Windows install).
 * Deliberately NOT resolved from PATH — a broken PATH must not break a call
 * that knows Windows is the platform.
 */
export function windowsPowerShellPath(): string {
  if (process.platform !== "win32") return "powershell.exe";
  return join(system32(), "WindowsPowerShell", "v1.0", "powershell.exe");
}
