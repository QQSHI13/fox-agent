/**
 * Stray-output quarantine: while the TUI owns the terminal, nothing else may
 * paint on it.
 *
 * Plugins, MCP children and library code write to stdout/stderr directly and
 * would shred the grid mid-frame. Those writes are RECORDED and never shown;
 * the accumulated text is printed at exit as one panel, so a broken plugin's
 * output is still reachable without it ever corrupting the running UI. The
 * TUI's own painting goes through `Bun.stdout.writer()` (term.ts), which none
 * of these patches touches.
 *
 * Four layers, because each one alone has a hole:
 *   1. `process.stdout/stderr.write` — ordinary JS calls;
 *   2. `Bun.stdout/stderr.write` — separate objects, so patching `process.*`
 *      never saw them;
 *   3. `console.*` — goes through its own bound references;
 *   4. the descriptors themselves (src/tui/own.ts dup2's fd 1/2 onto a capture
 *      file) — a child spawned with `stderr: "inherit"` or a native library
 *      writes to the fd and touches no JS property at all. This module reads
 *      back what that capture file collected.
 */
import type { Term } from "./term.ts";

/** chars retained for the exit panel */
const STRAY_CAP = 64_000;

export interface QuarantineHooks {
  term: Term;
  /** a write was intercepted: invalidate the row-hash diff so the next flush paints over it */
  onStray: () => void;
  /** put one line in the transcript; the stack is left to the exit panel */
  reportError: (summary: string, detail?: unknown) => void;
  gracefulExit: (code?: number) => void;
}

export interface Quarantine {
  /** write straight to the real stderr (for stacks the panel also shows) */
  rawErr: (s: string) => void;
  /** undo every patch, then print the captured panel onto the real terminal */
  restore: () => void;
}

export function installQuarantine(h: QuarantineHooks): Quarantine {
  // Bounded tail, not an unbounded array: a chatty plugin or MCP child can
  // print for the whole session, and the old `stray.push(s)` grew without
  // limit — then threw the last 40 lines of tens of thousands at exit.
  // Same policy keepTail() applies to tool output: retain the RECENT end
  // (what the user is waiting on) and report what was dropped. Trim to a line
  // boundary so the exit panel never opens mid-line.
  let stray = "";
  let strayDropped = 0;
  const origOut = process.stdout.write.bind(process.stdout);
  const origErr = process.stderr.write.bind(process.stderr);
  const origConsole = {
    log: console.log,
    info: console.info,
    warn: console.warn,
    error: console.error,
  };
  const asText = (c: unknown): string =>
    c instanceof Uint8Array ? new TextDecoder().decode(c) : String(c);
  const capStray = (chunk: unknown) => {
    const s = asText(chunk);
    stray += s;
    if (stray.length > STRAY_CAP) {
      const cut = stray.length - STRAY_CAP;
      strayDropped += cut;
      stray = stray.slice(cut);
      const nl = stray.indexOf("\n"); // drop the half line the cut landed in
      if (nl >= 0) {
        strayDropped += nl + 1;
        stray = stray.slice(nl + 1);
      }
    }
  };
  const swallow = (chunk: unknown, ...rest: unknown[]) => {
    capStray(chunk);
    // The write DID reach the terminal — we cannot un-write it. Worse, it
    // corrupted cells that `Screen`'s own buffers still believe are correct:
    // `flush()` compares each row's hash against `prevHash`, finds them equal,
    // writes nothing, and the scribble stays on screen forever. That is the
    // black input dock that only a manual refresh healed.
    //
    // forceRepaintAll() invalidates every row's hash, so the NEXT flush
    // re-emits the whole grid from the (intact) planes. Cheap — one fill of H
    // floats. `onStray` skips the bump from inside a paint: a plugin region
    // that writes every frame would otherwise re-arm the frame loop from
    // within itself and spin forever.
    h.onStray();
    (rest.find((x) => typeof x === "function") as (() => void) | undefined)?.();
    return true;
  };
  (process.stdout as { write: unknown }).write = swallow;
  (process.stderr as { write: unknown }).write = swallow;
  const origBunOut = Bun.stdout.write.bind(Bun.stdout);
  const origBunErr = Bun.stderr.write.bind(Bun.stderr);
  (Bun.stdout as unknown as { write: unknown }).write = swallow;
  (Bun.stderr as unknown as { write: unknown }).write = swallow;
  console.log = console.info = (...a: unknown[]) => capStray(a.map(String).join(" "));
  console.warn = console.error = (...a: unknown[]) => capStray(a.map(String).join(" "));

  // Draining runs on a timer rather than per frame: the capture is a file,
  // reading it costs a stat + read, and a child's diagnostics are not urgent.
  // Null capture path ⇒ ownership could not be taken (no libc), and the JS
  // patches above remain the only defence.
  let captureTimer: ReturnType<typeof setInterval> | null = null;
  if (h.term.capturePath() !== null) {
    const drainCaptured = () => {
      const text = h.term.drainCaptured();
      if (text) capStray(text);
    };
    captureTimer = setInterval(drainCaptured, 1000);
    captureTimer.unref?.();
  }

  /**
   * A synchronous throw nobody caught. Bun's default handler prints the stack
   * to fd 2 and exits — over the grid, with the alt screen still up and the
   * terminal left in raw mode. That is the "black screen" variant of the bug:
   * the user loses the UI, the session hint, and any explanation.
   *
   * Instead: put ONE line in the transcript, leave the stack for the exit
   * panel, and leave through the normal exit path so the terminal is restored.
   */
  function onUncaught(e: unknown) {
    try {
      origErr(`${(e as Error)?.stack ?? String(e)}\n`);
    } catch {}
    try {
      const msg = (e as Error)?.message ?? String(e);
      const stack = (e as Error)?.stack ?? "";
      // include the first stack frame so the transcript shows WHERE, not just
      // WHAT — a bare "internal error" with a minified-bundle stack is
      // unactionable
      const where = stack.split("\n")[1]?.trim() ?? "";
      h.reportError(`internal error: ${msg}${where ? ` — ${where}` : ""}`, e);
    } catch {}
    try {
      h.gracefulExit(1);
    } catch {
      process.exitCode = 1;
    }
  }
  process.on("uncaughtException", onUncaught);

  return {
    rawErr: (s: string) => origErr(s),
    restore: () => {
      (process.stdout as { write: unknown }).write = origOut;
      (process.stderr as { write: unknown }).write = origErr;
      (Bun.stdout as unknown as { write: unknown }).write = origBunOut;
      (Bun.stderr as unknown as { write: unknown }).write = origBunErr;
      Object.assign(console, origConsole);
      process.off("uncaughtException", onUncaught);
      // The descriptor capture lives in `term`, which restored fd 1/2 in
      // term.end() — that already ran, because the panel below must print on
      // the REAL terminal. Anything captured but not yet drained arrives here.
      if (captureTimer) {
        clearInterval(captureTimer);
        captureTimer = null;
      }
      const tail = h.term.drainCaptured();
      if (tail) capStray(tail);
      // The exit panel: everything the UI swallowed while it was up, in one
      // block. A plugin that printed a stack trace, an MCP child that
      // complained, a library that warned: all of it is here instead of being
      // lost (or smeared over the grid).
      if (!stray.length) return;
      // Strip control characters: this text is about to be written to the real
      // terminal AFTER the alt screen is gone, so an ESC in it would move the
      // cursor and recolor the user's shell prompt. Tab and newline stay;
      // everything else non-printing goes.
      const lines = stray
        .split("\n")
        .map((l) => l.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, ""))
        .filter((l) => l.trim().length > 0);
      const shown = lines.slice(-40);
      const rule = "─".repeat(Math.min(78, h.term.size?.().width ?? 78));
      const more = [
        lines.length > shown.length ? `… ${lines.length - shown.length} more line(s)` : "",
        strayDropped ? `… ${strayDropped} char(s) dropped past the ${STRAY_CAP}-char panel cap` : "",
      ].filter(Boolean);
      origErr(
        `\n${rule}\n` +
          ` fox-agent: ${lines.length} line(s) of output were captured while the TUI was running\n` +
          `${rule}\n` +
          `${shown.join("\n")}\n` +
          (more.length ? `${more.join("\n")}\n` : "") +
          `${rule}\n`,
      );
    },
  };
}
