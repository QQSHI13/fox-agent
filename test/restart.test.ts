/**
 * `/restart` re-execs fox-agent so a rebuilt binary takes effect.
 *
 * The dangerous part is not the exec — it is the ARGS. A bare relaunch opens a
 * NEW session, silently abandoning the transcript the user was reading, and
 * losing a `--config` override would make the restarted process read a
 * different file than the one it was launched with. Both are tested here
 * because neither fails loudly: the process comes up fine, just wrong.
 *
 * The exec path itself is not exercised — it replaces the test process. What is
 * pinned is the command line it would run.
 */
import { afterEach, describe, expect, test } from "bun:test";
import {
  canExecve,
  restartArgv,
  restartArgvFrom,
  ownerDaemonArgv,
  OWNER_FLAG,
  canRestart,
  requestRestart,
  restartCommandLine,
  setRestartHandler,
} from "../src/core/restart.ts";

afterEach(() => setRestartHandler(null));

/** Rewrite `process.argv` for one assertion, then restore. */
function withArgv<T>(argv: string[], fn: () => T): T {
  const saved = process.argv;
  process.argv = argv;
  try {
    return fn();
  } finally {
    process.argv = saved;
  }
}

describe("restartArgv", () => {
  test("resumes the same session", () => {
    const { args } = withArgv(["bun", "src/cli.ts"], () =>
      restartArgv("sess123"),
    );
    expect(args.slice(-2)).toEqual(["-c", "sess123"]);
  });

  test("an existing session selector is replaced, never duplicated", () => {
    // Two `-c` pairs would be ambiguous, and the later one is not guaranteed to
    // win — so the restart could resume the session the user just left.
    const { args } = withArgv(["bun", "src/cli.ts", "-c", "old"], () =>
      restartArgv("new"),
    );
    expect(args.filter((a) => a === "-c")).toHaveLength(1);
    expect(args.slice(-2)).toEqual(["-c", "new"]);
    expect(args).not.toContain("old");
  });

  test("a bare -c (resume newest) is dropped, not left dangling", () => {
    const { args } = withArgv(["bun", "src/cli.ts", "-c"], () =>
      restartArgv("s"),
    );
    expect(args.filter((a) => a === "-c")).toHaveLength(1);
    expect(args.slice(-2)).toEqual(["-c", "s"]);
  });

  test("a --continue selector is replaced the same way", () => {
    const { args } = withArgv(["bun", "src/cli.ts", "--continue", "old"], () =>
      restartArgv("s"),
    );
    expect(args).not.toContain("--continue");
    expect(args.slice(-2)).toEqual(["-c", "s"]);
  });

  test("other flags survive, so the restarted process matches the original", () => {
    // A --config override is the case that matters: dropping it would silently
    // read a different config file after the restart.
    const { args } = withArgv(
      ["bun", "src/cli.ts", "--config", "/tmp/x.toml", "--trust"],
      () => restartArgv("s"),
    );
    expect(args).toContain("--config");
    expect(args).toContain("/tmp/x.toml");
    expect(args).toContain("--trust");
  });

  test("a flag value that looks like a selector is not eaten", () => {
    // `-c` only consumes a following non-flag token, so a value stays put.
    const { args } = withArgv(["bun", "src/cli.ts", "--theme", "dark"], () =>
      restartArgv("s"),
    );
    expect(args).toContain("dark");
  });

  test("the program prefix is not repeated for a from-source run", () => {
    const { command, args } = withArgv(["bun", "src/cli.ts", "-c", "x"], () =>
      restartArgv("s"),
    );
    // From source, execPath is bun and the script path leads the args — exactly
    // once, or the relaunch would try to run the CLI as its own argument.
    expect(command).toBe(process.execPath);
    const scriptCount = args.filter((a) => a.endsWith("cli.ts")).length;
    expect(scriptCount).toBeLessThanOrEqual(1);
  });
});

describe("ownerDaemonArgv", () => {
  test("is daemon-shaped: the owner flag and socket, never a session selector", () => {
    // The regression: a daemon used to build its reload argv inline, and a
    // session-shaped restart argv would have appended `-c <id>` — making the
    // daemon resume a session instead of serving turns.
    const { command, args } = ownerDaemonArgv("/tmp/owner.sock");
    expect(command).toBe(process.execPath);
    expect(args).not.toContain("-c");
    expect(args).not.toContain("--continue");
    expect(args.slice(-2)).toEqual([OWNER_FLAG, "/tmp/owner.sock"]);
  });
});

/**
 * The `/$bunfs/` regression.
 *
 * A compiled binary's `process.argv` is `["bun", "/$bunfs/root/fox", …args]` and
 * `selfCommand().args` is EMPTY, while a from-source run is
 * `["/…/bun", "/…/src/cli.ts", …args]` with `selfCommand().args` holding the
 * script. Slicing `1 + self.args.length` therefore dropped the right number of
 * program items from source and ONE TOO FEW when compiled — the virtual
 * `/$bunfs/root/fox` path survived as a positional argument and fox reported
 * `unknown command '/$bunfs/root/fox'` after every restart.
 *
 * Both shapes are verified against real processes: a compiled probe prints
 * exactly those two argv layouts, including after re-exec'ing itself. These
 * tests pin the slicing so it cannot regress to depending on the mode.
 */
describe("both run modes slice the program prefix correctly", () => {
  const COMPILED_ARGV = [
    "bun",
    "/$bunfs/root/fox",
    "--config",
    "/tmp/x.toml",
    "-c",
    "old",
  ];
  const SOURCE_ARGV = [
    "/home/u/.bun/bin/bun",
    "/home/u/fox/src/cli.ts",
    "--config",
    "/tmp/x.toml",
    "-c",
    "old",
  ];

  test("compiled: the virtual bunfs path never reaches the relaunch", () => {
    const { command, args } = restartArgvFrom(
      COMPILED_ARGV,
      { command: "/usr/local/bin/fox", args: [] },
      "sess1",
    );
    expect(command).toBe("/usr/local/bin/fox");
    expect(args.join(" ")).not.toContain("$bunfs");
    // the user's real flags survive, plus exactly one resume selector
    expect(args).toEqual(["--config", "/tmp/x.toml", "-c", "sess1"]);
  });

  test("source: the script path leads the args exactly once", () => {
    const { command, args } = restartArgvFrom(
      SOURCE_ARGV,
      { command: "/home/u/.bun/bin/bun", args: ["/home/u/fox/src/cli.ts"] },
      "sess1",
    );
    expect(command).toBe("/home/u/.bun/bin/bun");
    expect(args).toEqual([
      "/home/u/fox/src/cli.ts",
      "--config",
      "/tmp/x.toml",
      "-c",
      "sess1",
    ]);
    expect(args.filter((a) => a.endsWith("cli.ts"))).toHaveLength(1);
  });

  test("both modes agree on the user arguments", () => {
    // The invariant that was violated: whatever the program prefix looks like,
    // the arguments the user typed are the same list.
    const compiled = restartArgvFrom(
      COMPILED_ARGV,
      { command: "fox", args: [] },
      "s",
    );
    const source = restartArgvFrom(
      SOURCE_ARGV,
      { command: "bun", args: ["cli.ts"] },
      "s",
    );
    const compiledUser = compiled.args.slice(0); // no program prefix
    const sourceUser = source.args.slice(1); // drop the script path
    expect(compiledUser).toEqual(sourceUser);
  });
});

describe("canExecve: the platform, not typeof", () => {
  // On win32 Bun 1.5.0 exposes process.execve as a function and it THROWS when
  // called ("The feature process.execve is unavailable on the current
  // platform"). A typeof probe passed, so /restart tore the TUI down before
  // finding out — and the owner daemon closed its socket and MCP children for
  // a reload that could never happen.
  test("win32 can never re-exec, whatever typeof says", () => {
    expect(canExecve("win32")).toBe(false);
  });

  test("a unix platform can re-exec when the runtime exposes execve", () => {
    const expected = typeof process.execve === "function";
    expect(canExecve("linux")).toBe(expected);
    expect(canExecve("darwin")).toBe(expected);
  });
});

describe("the restart door", () => {
  test("no host registered: canRestart is false and the refusal is explainable", () => {
    // A piped run or a test has no TUI to tear down, so it must say so rather
    // than exec from under the caller.
    expect(canRestart()).toBe(false);
    expect(requestRestart("s")).toBe(
      "restart is not available in this front end",
    );
  });

  test("a registered host receives the session and can refuse", () => {
    let asked: string | null = null;
    setRestartHandler((id) => {
      asked = id;
      return "a turn is running";
    });
    // A host is the whole question: a TUI on win32 still tears down and prints
    // the relaunch command (see app.ts), it just cannot exec in place.
    expect(canRestart()).toBe(true);
    expect(requestRestart("sess9")).toBe("a turn is running");
    expect(asked as string | null).toBe("sess9");
  });

  test("null means the host accepted", () => {
    setRestartHandler(() => null);
    expect(requestRestart("s")).toBeNull();
  });
});

describe("restartCommandLine", () => {
  test("reproduces the relaunch argv, quoting only what a shell would split", () => {
    const line = withArgv(
      ["bun", "src/cli.ts", "--config", "/tmp/a b.toml"],
      () => restartCommandLine("sess1"),
    );
    // a path with a space is quoted so pasting it back keeps the arg whole;
    // plain tokens are left alone
    expect(line).toContain('"/tmp/a b.toml"');
    expect(line).toContain("--config");
    expect(line.endsWith("-c sess1")).toBe(true);
  });

  test("ends with the resume selector", () => {
    const line = withArgv(["bun", "src/cli.ts"], () =>
      restartCommandLine("sess9"),
    );
    expect(line.endsWith("-c sess9")).toBe(true);
  });
});
