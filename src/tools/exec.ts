import { resolve } from "node:path";
import type { ToolDef } from "../providers/types.ts";
import type { ToolContext, ToolResult } from "../core/tool.ts";
import { fail, ok } from "../core/tool.ts";
import { setLongTimeout } from "../core/timers.ts";
import { childEnv } from "../core/childenv.ts";
import { shellArgv, shellName } from "../core/shell.ts";
import { winSystemExe } from "../core/winsys.ts";
import { cutTail } from "../core/text.ts";

export const execDef: ToolDef = {
  name: "exec",
  description:
    "Run a shell command (" +
    shellName() +
    ") starting from the session's directory. Each call is independent: the working directory NEVER carries over from a previous exec, so a `cd` has no effect on the next call — use the workdir argument (or `cd x && cmd` within one call) instead. For an interactive shell that keeps its directory, use pty. For background work, long-running jobs, and polling, use the repl tool's `jobs` API. Foreground runs return exit code + merged output (tail-capped, unless full:true). `full: true` lifts the per-result output cap for this call so you receive the whole output — use it when the capped tail is not enough; the hard memory guards and the display budget still apply (a gigantic result is excerpted head+tail with a note saying so, and `ctx restore` brings it back). Runs with full machine access.",
  parameters: {
    type: "object",
    properties: {
      cmd: { type: "string", description: "Command to run." },
      workdir: {
        type: "string",
        description:
          "Directory to run in, relative to the session directory. Applies to this call only.",
      },
      timeout_ms: {
        type: "number",
        description:
          "Kill the process tree after this many milliseconds; default 120000, no upper bound, 0 = no timeout (runs until it exits or is interrupted)",
      },
      full: {
        type: "boolean",
        description:
          "Return the full uncapped output for this call instead of the tail-capped default",
      },
    },
    required: [],
  },
};

/**
 * TERM then KILL the whole process group (the child is spawned `detached`, so
 * it leads its own session and `-pid` reaches grandchildren too).
 *
 * `kill(1)` is deliberately not used: BSD's kill on macOS does not accept `--`
 * as an end-of-options marker, so `kill -TERM -- -123` was a no-op there, and
 * forking a binary per timeout buys nothing. A group that is not there — the
 * child never became a leader, or it already exited — falls back to the single
 * pid rather than doing nothing.
 *
 * Returns a canceller so the caller can drop the pending SIGKILL once the
 * child has actually exited — otherwise the timer keeps the loop alive.
 */
export function killTree(pid: number): () => void {
  // Windows has no process groups: `process.kill(-pid)` throws there, and the
  // fallback names only the shell that was spawned, leaving its children
  // (the actual command) running. Taskkill /T walks the tree by parent pid —
  // measured on win32, `taskkill /T` alone (no /F) returns 128 with "can only
  // be terminated forcefully" for a console child such as ping or cmd, so the
  // polite pass buys nothing there and the /F /T is what actually stops a
  // command. Go straight to it rather than making every stop a two-step win.
  if (process.platform === "win32") {
    try {
      Bun.spawnSync([winSystemExe("taskkill.exe"), "/F", "/T", "/PID", String(pid)], {
        stdout: "ignore",
        stderr: "ignore",
      });
    } catch {}
    return () => {};
  }
  const signal = (sig: "SIGTERM" | "SIGKILL") => {
    try {
      process.kill(-pid, sig);
    } catch {
      try {
        process.kill(pid, sig);
      } catch {} // already gone
    }
  };
  signal("SIGTERM");
  const t = setTimeout(() => signal("SIGKILL"), 1_500);
  return () => clearTimeout(t);
}

/**
 * Spawn the child in its own process group — POSIX only.
 *
 * `detached` is what puts a child in its own session/group so `killTree` can
 * signal `-pid` and reach grandchildren (it replaces the `setsid` binary, which
 * macOS does not ship). Windows has no process groups (killTree walks the tree
 * with `taskkill /T`), and there it actively BREAKS output: spawning pwsh with
 * `detached: true` and `stdout: "pipe"` on win32 gave an empty stream and
 * exit 0 — `echo hello` produced nothing at all — while the same spawn without
 * `detached` worked. cmd.exe tolerates it, pwsh does not. Verbatim from
 * `bun.exe` 1.5.0 on Windows 10:
 *
 *   [pwsh detached] exit=0 out=""        [pwsh plain] exit=0 out="hello\r\n"
 *   [cmd  detached] exit=0 out="hello"   [cmd  plain] exit=0 out="hello\r\n"
 *
 * So the option is named for its one purpose and is off where it is both
 * useless and harmful.
 */
export const detachForTree = shouldDetach();

/** The platform predicate behind {@link detachForTree}, so a test can pin it. */
export function shouldDetach(platform: string = process.platform): boolean {
  return platform !== "win32";
}

export function spawnShell(cmd: string, cwd: string) {
  return Bun.spawn(shellArgv(cmd), {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
    detached: shouldDetach(),
    env: childEnv(undefined, cwd),
  });
}

// ---- foreground (with live output streaming to the UI) ---------------------

const MAX_FG_BYTES = 5_000_000;

export async function execRun(
  args: { cmd?: string; workdir?: string; timeout_ms?: number; full?: boolean },
  ctx: ToolContext,
): Promise<ToolResult> {
  if (!args.cmd) return fail("error: exec needs cmd");

  // Contract: exec's cwd never drifts. `ctx.cwd` is the session's directory and
  // is immutable for the session's lifetime, and `workdir` is resolved against it
  // per call rather than being remembered — so no command, however it wanders,
  // can move where the *next* exec starts. `pty` is the tool for a shell that
  // keeps its place.
  const cwd = args.workdir ? resolve(ctx.cwd, args.workdir) : ctx.cwd;
  // The caller owns the budget: any positive value is honoured (no 10-minute
  // ceiling nobody can see), and 0 means "no timeout" — the command runs until
  // it exits or is interrupted. Same contract as repl's timeout_ms.
  const rawTimeout = args.timeout_ms ?? 120_000;
  if (!Number.isFinite(rawTimeout) || rawTimeout < 0)
    return fail(
      "error: timeout_ms must be a non-negative number (0 = no timeout)",
    );
  const timeout = rawTimeout === 0 ? 0 : Math.max(1, Math.floor(rawTimeout));
  const proc = spawnShell(args.cmd, cwd);

  let killedBy = "";
  const kill: { cancel: (() => void) | null } = { cancel: null };
  // setLongTimeout, not setTimeout: a budget past the 32-bit wall would fire
  // after 1ms and kill the command instantly
  const timer =
    timeout > 0
      ? setLongTimeout(() => {
          killedBy = `timeout ${timeout}ms`;
          kill.cancel = killTree(proc.pid);
        }, timeout)
      : null;
  timer?.unref();
  const onAbort = () => {
    if (!killedBy) killedBy = "interrupted";
    kill.cancel = killTree(proc.pid);
  };
  ctx.signal?.addEventListener("abort", onAbort, { once: true });
  // an already-aborted signal never fires the listener above
  if (ctx.signal?.aborted) onAbort();

  // Live-stream output to the host (the TUI paints it under the in-flight call),
  // throttled so a chatty command costs a repaint, not a flood. The agent still
  // gets only the final merged result — streaming is a UI affordance.
  let pending = "";
  let lastFlush = 0;
  const streamOut = (delta: string) => {
    if (!ctx.emit || !ctx.callId) return;
    pending += delta;
    const now = Date.now();
    if (now - lastFlush < 120) return;
    lastFlush = now;
    const d = pending;
    pending = "";
    ctx.emit({ type: "tool_output", id: ctx.callId, delta: d });
  };
  const flushStream = () => {
    if (pending && ctx.emit && ctx.callId)
      ctx.emit({ type: "tool_output", id: ctx.callId, delta: pending });
    pending = "";
  };

  let stdout = "";
  let stderr = "";
  let dropped = 0;
  const capAppend = (cur: string, s: string): string => {
    const next = cur + s;
    if (next.length <= MAX_FG_BYTES) return next;
    // keep the tail (most recent output is what the model needs), count the drop
    dropped += next.length - MAX_FG_BYTES;
    return cutTail(next, MAX_FG_BYTES);
  };
  const read = async (stream: ReadableStream, sink: (s: string) => void) => {
    const dec = new TextDecoder();
    try {
      for await (const chunk of stream as unknown as AsyncIterable<Uint8Array>) {
        const s = dec.decode(chunk, { stream: true });
        sink(s);
        streamOut(s);
      }
    } catch {}
    // Flush the decoder: a stream that ends mid-character holds those bytes in
    // its internal buffer, and without this they were dropped rather than
    // surfaced as the replacement character. Same reasoning as the pty cursor.
    try {
      const tail = dec.decode();
      if (tail) {
        sink(tail);
        streamOut(tail);
      }
    } catch {}
  };
  let code: number;
  try {
    // A backgrounded grandchild inherits stdout/stderr, so the reads can stay
    // open long after the shell itself exited (`sleep 300 &` blocked for 300 s
    // and ESC was a no-op). Race the drain against process exit with a short
    // grace window for output still in flight.
    const drain = Promise.all([
      read(
        proc.stdout as ReadableStream,
        (s) => (stdout = capAppend(stdout, s)),
      ),
      read(
        proc.stderr as ReadableStream,
        (s) => (stderr = capAppend(stderr, s)),
      ),
    ]);
    const exited = proc.exited.then(async (c) => {
      await Promise.race([
        drain,
        new Promise<void>((r) => setTimeout(r, 150)),
      ]);
      return c;
    });
    code = await exited;
    void drain.catch(() => {});
    flushStream();
    timer?.clear();
    // Do not clear `kill.cancel` here: `kill.cancel` only cancels the pending
    // SIGKILL timer. Once the leader exits we still give the group a moment to
    // die — a grandchild that ignored SIGTERM must not survive because the
    // leader happened to exit first. The timer is unref'd, so it never holds
    // the loop open.
  } finally {
    ctx.signal?.removeEventListener("abort", onAbort);
  }

  let s = "";
  if (stdout.trim()) s += stdout;
  if (stderr.trim()) s += (s ? "\n[stderr]\n" : "") + stderr;
  s = s.trimEnd();
  // The cap dropped the head of the stream before it was ever stored: say so
  // explicitly. `chattyCap(s, s.length)` used to be called here where
  // cap === length, so it always returned the text unchanged — a >5 MB output
  // looked complete while its head was gone for good.
  if (dropped > 0)
    s = `… (${dropped} chars dropped from the start of the output — too chatty; re-run with a narrower request)\n${s}`;
  // The turn loop stores the whole result and applies the presentation cap as a
  // revertible view op (ctx restore brings back the full text). full:true still
  // marks uncapped so the presentation pass skips it.
  let head = `exit ${code}`;
  if (killedBy) head += ` (${killedBy})`;
  const body = `${head}\n${s || "(no output)"}`;
  const result = code === 0 && !killedBy ? ok(body) : fail(body);
  return args.full ? { ...result, uncapped: true } : result;
}
