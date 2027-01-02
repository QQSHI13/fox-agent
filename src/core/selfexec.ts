/**
 * How to re-launch this fox-agent as another process.
 *
 * Compiled and from-source runs need opposite halves of the same pair. In a
 * `bun build --compile` binary `process.execPath` IS fox-agent and `Bun.main` is
 * a virtual `/$bunfs/root/...` path that no process can execute; running from
 * source it is the other way around — `execPath` is bun and `Bun.main` is
 * `src/cli.ts`. Probed both, rather than assumed.
 *
 * Was `selfAgent()` in tools/task.ts, which needed it for ACP subagents; the
 * owner daemon (`owner/daemon.ts`) needs the same answer, so it lives here
 * instead of being duplicated with a second set of probes that could drift.
 */
import { existsSync } from "node:fs";

/**
 * Does `main` name the virtual root a compiled binary reports?
 *
 * Both spellings exist: unix gives `/$bunfs/root/<name>`, win32 gives
 * `B:/~BUN/root/<name>`. Neither is a path any process can execute — and on
 * win32 `existsSync` answers TRUE for it (`B:/~BUN/...` is a Bun fs shim), so
 * existence cannot be the test. Missing the win32 spelling made every compiled
 * Windows run think it was running from source: `canSelfExec()` was false, so
 * the TUI never spawned the owner daemon and reported "no owner daemon to
 * subscribe to", and `selfCommand()` handed the virtual path to the spawner.
 */
export function isCompiledMain(main: string): boolean {
  return main.startsWith("/$bunfs/") || /(^|[\\/])~BUN[\\/]/.test(main);
}

export function selfCommand(): { command: string; args: string[] } {
  const main = Bun.main;
  const compiled = isCompiledMain(main) || !existsSync(main);
  return { command: process.execPath, args: compiled ? [] : [main] };
}

/**
 * Whether `selfCommand()` would relaunch fox-agent itself.
 *
 * False under `bun test` (Bun.main is the test file) and inside any embedder
 * that imported the SDK: passing --owner-daemon to THOSE would start the wrong
 * program. Callers that spawn a copy of themselves check this first and fall
 * back instead of guessing.
 */
export function canSelfExec(): boolean {
  const main = Bun.main;
  return (
    isCompiledMain(main) ||
    /(^|[\\/])cli\.ts$/.test(main) ||
    !existsSync(main)
  );
}
