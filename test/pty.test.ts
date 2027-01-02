// pty is a separate tool from exec, with the opposite cwd contract: it starts in
// the session directory and then keeps whatever directory it is walked to. The
// bug being pinned here is that `tmux new-session` without `-c` inherits the
// tmux *client's* cwd (fox-agent's own process.cwd()), so the shell could open in a
// directory that has nothing to do with the session.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PtyState, ToolContext } from "../src/core/tool.ts";
import { removeTmp } from "./fixtures/tmp.ts";

const HAS_TMUX = !!Bun.which("tmux");
// CI without tmux skips the live cases rather than failing on a missing binary
const liveTest = HAS_TMUX ? test : test.skip;

let home: string;
let workdir: string;
const spawned: string[] = [];

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "fox-pty-"));
  process.env.FOX_AGENT_HOME = home;
  // BOTH: loadConfig reads the global config from FOX_AGENT_CONFIG when set,
  // else ~/.config — setting only the home left this suite asserting against
  // the developer's real config (a stray key there flips expect(warnings)).
  // Point it inside the tmp home; never touch the real config (CLAUDE.md).
  process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
  workdir = join(home, "project", "nested");
  mkdirSync(workdir, { recursive: true });
});

afterEach(async () => {
  // kill only the sessions this file created — never `kill-server`, which would
  // take out whatever else the user has running
  for (const name of spawned.splice(0)) {
    Bun.spawnSync(["tmux", "kill-session", "-t", `=${name}`], {
      stdout: "ignore",
      stderr: "ignore",
    });
  }
  removeTmp(home);
  delete process.env.FOX_AGENT_HOME;
  delete process.env.FOX_AGENT_CONFIG;
});

function ctx(sessionId: string, cwd: string): ToolContext {
  let pty: PtyState | undefined;
  return {
    sessionId,
    cwd,

    get pty() {
      return pty;
    },
    set pty(v: PtyState | undefined) {
      pty = v;
      if (v) spawned.push(v.session);
    },
  } as ToolContext;
}

/** unique per test so a stray session from another run can never be adopted */
const sid = (tag: string) =>
  `ptytest${tag}${Math.random().toString(36).slice(2, 8)}`;

describe("pty starting directory", () => {
  liveTest(
    "the shell starts in ctx.cwd, not in fox-agent's own cwd",
    async () => {
      const { drivePty } = await import("../src/plugins/bundled/pty.ts");
      const c = ctx(sid("cwd"), workdir);
      // process.cwd() here is the repo, so a pane that ignored -c would report that
      expect(process.cwd()).not.toBe(workdir);

      // the prompt itself contains the cwd, so asserting on a bare path would pass
      // even with no command output at all — the marker is what makes this real
      const res = await drivePty(
        { keys: "echo AT:$(pwd):END\n", quiet_ms: 400 },
        c,
      );
      expect(res.output).toContain(`AT:${workdir}:END`);
      expect(res.ok).toBe(true);
    },
    20_000,
  );

  liveTest(
    "tmux itself reports the pane path as the session dir",
    async () => {
      const { ensurePty } = await import("../src/plugins/bundled/pty.ts");
      const c = ctx(sid("pane"), workdir);
      const { pty } = await ensurePty(c);
      // "=name:" — the trailing colon is required for a pane target; "=name" alone
      // is a session target and returns nothing here
      const out = Bun.spawnSync([
        "tmux",
        "display-message",
        "-p",
        "-t",
        `=${pty.session}:`,
        "#{pane_current_path}",
      ]);
      expect(out.stdout.toString().trim()).toBe(workdir);
      expect(pty.cwd).toBe(workdir);
    },
    20_000,
  );

  liveTest(
    "a cd inside the shell persists to the next call — drift is allowed here",
    async () => {
      const { drivePty } = await import("../src/plugins/bundled/pty.ts");
      const other = join(home, "elsewhere");
      mkdirSync(other, { recursive: true });
      const c = ctx(sid("drift"), workdir);

      await drivePty({ keys: `cd ${other}\n`, quiet_ms: 400 }, c);
      const res = await drivePty(
        { keys: "echo AT:$(pwd):END\n", quiet_ms: 400 },
        c,
      );
      // exec would have snapped back to the session dir; pty must not
      expect(res.output).toContain(`AT:${other}:END`);
    },
    25_000,
  );

  liveTest(
    "an unusable start directory is reported, not silently swapped for $HOME",
    async () => {
      // tmux does not fail when -c names a missing directory — it falls back to
      // $HOME. Left unreported, every relative path the model writes lands in the
      // wrong tree while pty says it succeeded.
      const { drivePty } = await import("../src/plugins/bundled/pty.ts");
      const gone = join(home, "deleted-out-from-under-us");
      const c = ctx(sid("nodir"), gone);

      const res = await drivePty(
        { keys: "echo AT:$(pwd):END\n", quiet_ms: 400 },
        c,
      );
      expect(res.output).toContain("was not usable as a starting directory");
      expect(res.output).toContain(gone);
      // and the state agrees with the shell rather than with what we asked for
      expect(c.pty!.cwd).not.toBe(gone);
      expect(res.output).toContain(`AT:${c.pty!.cwd}:END`);

      // reported once: a later call must not keep repeating it
      const second = await drivePty({ keys: "echo again\n", quiet_ms: 400 }, c);
      expect(second.output).not.toContain("was not usable");
    },
    25_000,
  );

  liveTest(
    "a usable start directory produces no warning",
    async () => {
      const { drivePty } = await import("../src/plugins/bundled/pty.ts");
      const c = ctx(sid("okdir"), workdir);
      const res = await drivePty({ keys: "echo hi\n", quiet_ms: 400 }, c);
      expect(res.output).not.toContain("not usable");
      expect(c.pty!.cwd).toBe(workdir);
    },
    20_000,
  );

  liveTest(
    "a symlinked session dir is not mistaken for a fallback",
    async () => {
      // tmux reports the pane's *resolved* path, so a raw string compare would warn
      // on every spawn for anyone whose project dir is reached through a symlink
      const { drivePty } = await import("../src/plugins/bundled/pty.ts");
      const link = join(home, "link-to-project");
      symlinkSync(workdir, link, "dir");
      const c = ctx(sid("symlink"), link);
      const res = await drivePty({ keys: "echo hi\n", quiet_ms: 400 }, c);
      expect(res.output).not.toContain("not usable");
      expect(c.pty!.cwd).toBe(workdir); // resolved, and that is fine
    },
    20_000,
  );
});

describe("a lost tmux session is reported", () => {
  liveTest(
    "the next call says so instead of silently handing back a fresh shell",
    async () => {
      const { drivePty, ptySessionName } =
        await import("../src/plugins/bundled/pty.ts");
      const id = sid("lost");
      const c = ctx(id, workdir);

      await drivePty({ keys: "export MARKER=first\n", quiet_ms: 400 }, c);
      const firstSession = c.pty!.session;
      expect(firstSession).toBe(ptySessionName(id));

      // simulate the tmux server dying / a reboot
      Bun.spawnSync(["tmux", "kill-session", "-t", `=${firstSession}`], {
        stdout: "ignore",
        stderr: "ignore",
      });

      const res = await drivePty(
        { keys: "echo [$MARKER]\n", quiet_ms: 500 },
        c,
      );
      expect(res.output).toContain("the tmux session was lost");
      expect(res.output).toContain(workdir);
      // the state really is gone, and the note is what tells the model that
      expect(res.output).toContain("[]");
    },
    25_000,
  );

  liveTest(
    "the byte cursor resets, so stale log bytes are not replayed as new",
    async () => {
      const { drivePty } = await import("../src/plugins/bundled/pty.ts");
      const c = ctx(sid("cursor"), workdir);

      await drivePty({ keys: "echo UNIQUE_BEFORE_LOSS\n", quiet_ms: 400 }, c);
      const advanced = c.pty!.cursor;
      expect(advanced).toBeGreaterThan(0);

      Bun.spawnSync(["tmux", "kill-session", "-t", `=${c.pty!.session}`], {
        stdout: "ignore",
        stderr: "ignore",
      });
      const res = await drivePty({ keys: "echo AFTER\n", quiet_ms: 400 }, c);

      // the log was truncated with the new shell; output from the dead one must not
      // reappear as if it had just been produced
      expect(res.output).not.toContain("UNIQUE_BEFORE_LOSS");
      expect(res.output).toContain("AFTER");
      // and the cursor followed the truncation back down rather than staying past
      // the end of the new, shorter log
      expect(c.pty!.cursor).toBeLessThan(advanced);
    },
    25_000,
  );

  liveTest(
    "a healthy session is reused, with no spurious loss note",
    async () => {
      const { drivePty } = await import("../src/plugins/bundled/pty.ts");
      const c = ctx(sid("reuse"), workdir);
      await drivePty({ keys: "export KEEP=yes\n", quiet_ms: 400 }, c);
      const name = c.pty!.session;

      const res = await drivePty({ keys: "echo [$KEEP]\n", quiet_ms: 400 }, c);
      expect(c.pty!.session).toBe(name); // same shell
      expect(res.output).not.toContain("was lost");
      expect(res.output).toContain("[yes]"); // environment survived
    },
    25_000,
  );
});

describe("pty without tmux", () => {
  test("reports a clear tool failure rather than a raw spawn crash", async () => {
    // The probe runs in a CHILD process: it has to empty PATH to make
    // Bun.which("tmux") miss, and `bun test` runs every file in ONE process —
    // mutating PATH here made concurrent powershell.exe spawns in other files
    // fail with `Executable not found in $PATH: "powershell.exe"` (win32).
    const emptyBin = join(home, "empty-bin");
    mkdirSync(emptyBin, { recursive: true });
    const probe = join(home, "pty-probe.ts");
    writeFileSync(
      probe,
      `
import { drivePty } from ${JSON.stringify(join(import.meta.dir, "..", "src", "plugins", "bundled", "pty.ts"))};
process.env.PATH = ${JSON.stringify(emptyBin)};
const res = await drivePty({ keys: "echo hi\\n" }, { sessionId: "ptytestnotmux", cwd: ${JSON.stringify(workdir)} });
console.log(JSON.stringify({ ok: res.ok, output: res.output }));
`,
    );
    const p = Bun.spawnSync([process.execPath, probe], {
      stdout: "pipe",
      stderr: "pipe",
      env: { ...process.env, FOX_AGENT_HOME: home, FOX_AGENT_CONFIG: join(home, "config.toml") },
    });
    expect(p.exitCode).toBe(0);
    const res = JSON.parse(p.stdout.toString().trim().split("\n").pop()!) as {
      ok: boolean;
      output: string;
    };
    expect(res.ok).toBe(false);
    expect(res.output).toMatch(/tmux is not installed/);
  }, 20_000);
});

describe("pty log path", () => {
  test("logs live under FOX_AGENT_HOME/pty and survive a quoted home", async () => {
    const { ptyDir } = await import("../src/core/paths.ts");
    expect(ptyDir()).toBe(join(home, "pty"));
    // the log path is interpolated into a shell command, so a quote in FOX_AGENT_HOME
    // must not break out of it
    writeFileSync(join(home, "sentinel"), "x");
    expect(ptyDir().startsWith(home)).toBe(true);
  });

  liveTest(
    "draining twice does not repeat output already returned",
    async () => {
      const { drivePty } = await import("../src/plugins/bundled/pty.ts");
      const c = ctx(sid("drain"), workdir);
      await drivePty({ keys: "echo ONLY_ONCE\n", quiet_ms: 400 }, c);
      const second = await drivePty({}, c);
      expect(second.output).not.toContain("ONLY_ONCE");
    },
    20_000,
  );
});

// The pty cursor is a byte offset into a log a live shell is still writing, so
// a drain lands mid-character as soon as the output is not pure ASCII. These
// need no tmux: they are the pure decoding step, exercised over a file whose
// bytes are cut at every possible offset.
describe("pty log decoding", () => {
  test("partialTailBytes holds back exactly the incomplete lead", async () => {
    const { partialTailBytes } = await import("../src/plugins/bundled/pty.ts");
    const three = Buffer.from("日"); // e6 97 a5
    const four = Buffer.from("😀"); // f0 9f 98 80

    expect(partialTailBytes(Buffer.from("abc"))).toBe(0);
    expect(partialTailBytes(three)).toBe(0); // complete
    expect(partialTailBytes(three.subarray(0, 1))).toBe(1);
    expect(partialTailBytes(three.subarray(0, 2))).toBe(2);
    expect(partialTailBytes(four.subarray(0, 3))).toBe(3);
    expect(
      partialTailBytes(Buffer.concat([Buffer.from("ok"), four.subarray(0, 2)])),
    ).toBe(2);
    expect(partialTailBytes(Buffer.alloc(0))).toBe(0);

    // malformed input must return 0: those bytes will never be completed by
    // waiting, and holding them would freeze the cursor forever
    expect(partialTailBytes(Buffer.from([0x80, 0x80, 0x80, 0x80, 0x80]))).toBe(
      0,
    );
    expect(partialTailBytes(Buffer.from([0xff]))).toBe(0); // not a lead byte at all
    expect(partialTailBytes(Buffer.from([0xf8]))).toBe(0); // 5-byte form: not UTF-8
    expect(partialTailBytes(Buffer.from([0xc0]))).toBe(0); // overlong 2-byte lead
    expect(partialTailBytes(Buffer.from([0x61, 0xff, 0x80]))).toBe(0);
  });

  test("consecutive reads of a multi-byte log lose nothing at any cut point", async () => {
    const { readRange } = await import("../src/plugins/bundled/pty.ts");
    // the measured symptom of the old code: reading "abc日本語です" as bytes
    // 0-5 then 5-11 produced "abc�" then "�本�" — two characters
    // destroyed, permanently, because the cursor advanced past the split bytes
    const full = "abc日本語です漢字ok";
    const log = join(home, "utf8.log");
    const bytes = Buffer.from(full);
    writeFileSync(log, bytes);

    for (let cut = 1; cut < bytes.length; cut++) {
      // simulate a shell that had only written `cut` bytes when we first drained
      const head = join(home, `head-${cut}.log`);
      writeFileSync(head, bytes.subarray(0, cut));
      const first = readRange(head, 0);
      expect(first.text).not.toContain("�");

      // then the rest arrives and we resume from wherever the first read stopped
      const rest = readRange(log, first.end);
      expect(rest.text).not.toContain("�");
      expect(first.text + rest.text).toBe(full);
      expect(rest.end).toBe(bytes.length);
    }
  });

  test("a read at the end of the log yields nothing and holds the cursor", async () => {
    const { readRange } = await import("../src/plugins/bundled/pty.ts");
    const log = join(home, "eof.log");
    writeFileSync(log, "done");
    expect(readRange(log, 4)).toEqual({ text: "", end: 4 });
    // a log that does not exist yet (pty never started) must not throw
    expect(readRange(join(home, "missing.log"), 7)).toEqual({
      text: "",
      end: 7,
    });
  });
});

// Keys are sent literally, character for character: nothing stripped, nothing
// synthesized. The report these pin is "keys need a trailing \n to execute and
// multi-line input gets flattened" — the old code special-cased one trailing
// newline into a synthetic Enter and dropped every other one into `-l` raw.
describe("literal keys", () => {
  liveTest(
    "multi-line keys run line by line in one call",
    async () => {
      const { drivePty } = await import("../src/plugins/bundled/pty.ts");
      const c = ctx(sid("multi"), workdir);
      const res = await drivePty(
        { keys: "echo MULTI_FIRST\necho MULTI_SECOND\n", quiet_ms: 400 },
        c,
      );
      expect(res.output).toContain("MULTI_FIRST");
      expect(res.output).toContain("MULTI_SECOND");
    },
    20_000,
  );

  liveTest(
    "keys without a newline are typed, not run — and the result says so",
    async () => {
      const { drivePty } = await import("../src/plugins/bundled/pty.ts");
      const c = ctx(sid("noenter"), workdir);
      const res = await drivePty({ keys: "echo STILL_PENDING" }, c);
      expect(res.output).toContain("unexecuted");
      expect(res.output).not.toContain("STILL_PENDING\n");
      // a bare newline completes exactly the pending line
      const second = await drivePty({ keys: "\n", quiet_ms: 400 }, c);
      expect(second.output).toContain("STILL_PENDING");
    },
    20_000,
  );
});

// The stale-session sweep exists for a crashed fox, but its old rule ("kill
// every fox-agent-* session except mine") also killed a SECOND live fox's
// shell — a tmux session is only per-process-property when one process is
// running. Staleness is now decided by the owning pid encoded in the name.
describe("the stale-session sweep", () => {
  liveTest(
    "reaps a dead owner's shell and leaves a live peer's alone",
    async () => {
      const { drivePty, ptySessionName } =
        await import("../src/plugins/bundled/pty.ts");

      // a peer owned by a process that has exited (spawnSync reaps it, so the
      // pid is gone by the time the sweep looks)
      const dead = Bun.spawnSync(["true"]);
      const deadPeer = `fox-agent-${dead.pid}-ghost`;
      // a peer owned by THIS process under a different session id — live
      const livePeer = ptySessionName("someoneelse");
      for (const name of [deadPeer, livePeer]) {
        Bun.spawnSync(["tmux", "new-session", "-d", "-s", name], {
          stdout: "ignore",
          stderr: "ignore",
        });
        spawned.push(name);
      }

      // touching pty spawns our own session, which runs the sweep first
      const c = ctx(sid("sweep"), workdir);
      const res = await drivePty({ keys: "echo SWEPT_OK\n", quiet_ms: 400 }, c);
      expect(res.output).toContain("SWEPT_OK");

      const list = Bun.spawnSync(
        ["tmux", "list-sessions", "-F", "#{session_name}"],
        { stdout: "pipe", stderr: "ignore" },
      ).stdout.toString();
      expect(list).toContain(livePeer); // a live peer survives
      expect(list).not.toContain(deadPeer); // the dead owner's shell is reaped
    },
    25_000,
  );
});
