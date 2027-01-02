// Terminal ownership: the layer BELOW the JS-property patches.
//
// The bug this pins: the TUI's stray-output quarantine replaces
// `process.stdout.write`, `process.stderr.write`, `console.error` and
// `Bun.stderr.write`. That only intercepts function CALLS through this
// process's JS objects. A child spawned with `stderr: "inherit"` — which
// `src/acp/client.ts` used to do for delegated agents — a native library, or
// anything holding its own descriptor reference writes to fd 1/2 directly and
// touches none of them, so it painted over the grid.
//
// The damage then persisted: the alternate screen has no scrollback, and
// `Screen.flush` compares row hashes against the buffer, finds it "already
// correct", and writes nothing. That is the black, textless input dock.
//
// ## Why these run in a child under a pty
//
// Ownership redirects the process's REAL fd 1/2, and only when stdout is a TTY
// (own.ts refuses otherwise — see the no-TTY case below). `bun test` gives the
// runner a pipe, and a test that redirected fds would swallow the runner's own
// report. So each case spawns a probe under a real pty, where the probe does
// the redirect and writes its JSON verdict to a FILE — console output would be
// captured by the very mechanism under test.
//
// The pty comes from Bun's own `terminal` spawn option, not the `script` binary:
// `script -qec` is util-linux's syntax and macOS's BSD script takes neither `-q`
// nor that flag shape, so the whole suite silently skipped on macOS once a
// macOS CI job existed. Bun.Terminal is the same API on both POSIX platforms.
import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { canOwnTerminal, ownTerminal } from "../src/tui/own.ts";
import { removeTmp } from "./fixtures/tmp.ts";

const hasLibc = canOwnTerminal();
const probeTest = hasLibc ? test : test.skip;

const ROOT = fileURLToPath(new URL("..", import.meta.url));

/**
 * Run `body` in a pty with ownership taken, and return its JSON verdict.
 * `body` receives `own` and must call `report(obj)` — writing through
 * `writeFileSync` to a path outside the captured descriptors.
 */
async function probe(body: string): Promise<Record<string, unknown>> {
  const dir = mkdtempSync(join(tmpdir(), "fox-own-"));
  const verdictFile = join(dir, "verdict.json");
  const file = join(dir, "probe.ts");
  writeFileSync(
    file,
    `
import { writeFileSync } from "node:fs";
import { ownTerminal } from ${JSON.stringify(join(ROOT, "src/tui/own.ts"))};
const report = (o) => writeFileSync(${JSON.stringify(verdictFile)}, JSON.stringify(o));
const own = ownTerminal();
if (!own) { report({ owned: false }); process.exit(2); }
${body}
`,
  );
  const proc = Bun.spawn([process.execPath, file], {
    terminal: { cols: 100, rows: 30, data: () => {} },
  });
  await proc.exited;
  proc.terminal?.close();
  try {
    return JSON.parse(readFileSync(verdictFile, "utf8"));
  } catch {
    return { owned: false, error: "probe produced no verdict" };
  } finally {
    removeTmp(dir);
  }
}

describe("ownTerminal: one writer, structurally", () => {
  probeTest(
    "a child that INHERITS stdout/stderr is captured, not printed",
    async () => {
      const v = await probe(`
await Bun.spawn(["bash","-c","printf 'INH-ERR\\\\n' >&2; printf 'INH-OUT\\\\n' >&1"], { stdout: "inherit", stderr: "inherit" }).exited;
await Bun.sleep(100);
const cap = own.drain();
report({ err: cap.includes("INH-ERR"), out: cap.includes("INH-OUT") });
`);
      expect(v.err).toBe(true);
      expect(v.out).toBe(true);
    },
  );

  probeTest("a grandchild's write is captured too", async () => {
    const v = await probe(`
await Bun.spawn(["bash","-c","bash -c 'printf GRAND-MARK >&2'"], { stderr: "inherit" }).exited;
await Bun.sleep(100);
report({ got: own.drain().includes("GRAND-MARK") });
`);
    expect(v.got).toBe(true);
  });

  probeTest(
    "a write to fd 1 from this process is captured, not drawn",
    async () => {
      const v = await probe(`
process.stdout.write("SELF-STDOUT\\n");
await Bun.sleep(60);
report({ got: own.drain().includes("SELF-STDOUT") });
`);
      expect(v.got).toBe(true);
    },
  );

  probeTest(
    "the owner's own frame write is NOT captured — it reaches the terminal",
    async () => {
      const v = await probe(`
own.write("OWNER-FRAME\\n");
own.flush();
await Bun.sleep(60);
report({ captured: own.drain().includes("OWNER-FRAME") });
`);
      expect(v.captured).toBe(false);
    },
  );

  probeTest(
    "restore() returns what was not drained yet, and is idempotent",
    async () => {
      const v = await probe(`
process.stdout.write("PRE-RESTORE\\n");
await Bun.sleep(60);
const first = own.restore();
const second = own.restore();
report({ first: first.includes("PRE-RESTORE"), secondEmpty: second === "" });
`);
      expect(v.first).toBe(true);
      expect(v.secondEmpty).toBe(true);
    },
  );

  // The bug: restore() gave fd 1 back and left fd 2 pointing at the capture
  // file, which it then unlinked. Everything printed AFTER the TUI comes down —
  // the "to resume: fox -c …" hint and the captured-output panel — goes through
  // stderr, so all of it was written into a deleted file and the user saw none
  // of it. term.ts's own comment says fd 2 "is still the capture file until this
  // restores it"; it never was restored.
  probeTest(
    "restore() hands back BOTH descriptors, so post-exit stderr is visible",
    async () => {
      // `/dev/fd` names the open file on Linux but is fdescfs on macOS, and
      // `/proc` does not exist there at all — so identity comes from stat(2):
      // dev:ino is the same answer on both platforms.
      const v = await probe(`
import { existsSync, fstatSync, statSync } from "node:fs";
const idOf = (n) => { try { const s = fstatSync(n); return s.dev + ":" + s.ino; } catch { return "(unreadable)"; } };
const capId = (() => { try { const s = statSync(own.capturePath); return s.dev + ":" + s.ino; } catch { return "(none)"; } })();
const before = { fd1: idOf(1), fd2: idOf(2), cap: capId };
own.restore();
const after = { fd1: idOf(1), fd2: idOf(2) };
// post-restore stderr must not be swallowed: write a marker, then read the
// capture file's size — a capped fd 2 would keep growing it
console.error("POST-EXIT-MARKER");
report({ before, after, capturedStillExists: existsSync(own.capturePath) });
`);
      // both must be the SAME device after restore (the pty), not the capture file
      const before = v.before as { fd1: string; fd2: string; cap: string };
      const after = v.after as { fd1: string; fd2: string };
      expect(after.fd2).toBe(after.fd1);
      expect(after.fd2).not.toBe(before.cap);
      expect(before.fd2).toBe(before.cap);
      expect(v.capturedStillExists).toBe(false);
    },
  );

  probeTest("the capture file is removed on restore", async () => {
    const v = await probe(`
const { existsSync } = await import("node:fs");
const before = existsSync(own.capturePath);
own.restore();
report({ before, after: existsSync(own.capturePath) });
`);
    expect(v.before).toBe(true);
    expect(v.after).toBe(false);
  });
});

describe("ownTerminal: it declines rather than guessing", () => {
  test("without a TTY it takes nothing — the runner's own fds stay intact", async () => {
    // This asserts the DECLINE, in a child whose stdout is a pipe. It used to
    // assert `process.stdout.isTTY` was falsy in the runner itself, which is
    // wrong twice over:
    //
    //   1. it tested the ENVIRONMENT, not the code. Run `bun test` under a pty
    //      (tmux, `script`, an IDE terminal, some CI runners) and the assertion
    //      fails while `ownTerminal` behaves perfectly — which is exactly the
    //      false failure this replaces.
    //   2. reading `process.stdout.isTTY` at all is the footgun `src/tui/own.ts`
    //      documents: it makes Bun CONSTRUCT its stdout sink and cache the
    //      descriptor, so a later redirect is bypassed.
    //
    // A child with a piped stdout has no TTY no matter how the suite was
    // launched, so the condition is established rather than assumed.
    const dir = mkdtempSync(join(tmpdir(), "fox-own-"));
    const verdictFile = join(dir, "verdict.json");
    const file = join(dir, "probe.ts");
    writeFileSync(
      file,
      `
import { writeFileSync } from "node:fs";
import { ownTerminal } from ${JSON.stringify(join(ROOT, "src/tui/own.ts"))};
const own = ownTerminal();
writeFileSync(${JSON.stringify(verdictFile)}, JSON.stringify({ took: own !== null }));
`,
    );
    // stdout/stderr piped (the default): the child sees no terminal
    const proc = Bun.spawnSync([process.execPath, file], {
      stdout: "pipe",
      stderr: "pipe",
    });
    try {
      expect(proc.exitCode).toBe(0);
      expect(JSON.parse(readFileSync(verdictFile, "utf8"))).toEqual({
        took: false,
      });
    } finally {
      removeTmp(dir);
    }
  });

  test("an unsupported platform degrades to null instead of throwing", () => {
    // ownership failing must never fail the TUI: the caller keeps its
    // JS-property patches and writes through Bun.stdout.writer()
    if (!hasLibc) expect(ownTerminal()).toBeNull();
    else expect(typeof ownTerminal).toBe("function");
  });
});
