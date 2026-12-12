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
import { restartArgv, canRestart, requestRestart, setRestartHandler } from "../src/core/restart.ts";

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
    const { args } = withArgv(["bun", "src/cli.ts"], () => restartArgv("sess123"));
    expect(args.slice(-2)).toEqual(["-c", "sess123"]);
  });

  test("an existing session selector is replaced, never duplicated", () => {
    // Two `-c` pairs would be ambiguous, and the later one is not guaranteed to
    // win — so the restart could resume the session the user just left.
    const { args } = withArgv(["bun", "src/cli.ts", "-c", "old"], () => restartArgv("new"));
    expect(args.filter((a) => a === "-c")).toHaveLength(1);
    expect(args.slice(-2)).toEqual(["-c", "new"]);
    expect(args).not.toContain("old");
  });

  test("a bare -c (resume newest) is dropped, not left dangling", () => {
    const { args } = withArgv(["bun", "src/cli.ts", "-c"], () => restartArgv("s"));
    expect(args.filter((a) => a === "-c")).toHaveLength(1);
    expect(args.slice(-2)).toEqual(["-c", "s"]);
  });

  test("a --continue selector is replaced the same way", () => {
    const { args } = withArgv(["bun", "src/cli.ts", "--continue", "old"], () => restartArgv("s"));
    expect(args).not.toContain("--continue");
    expect(args.slice(-2)).toEqual(["-c", "s"]);
  });

  test("other flags survive, so the restarted process matches the original", () => {
    // A --config override is the case that matters: dropping it would silently
    // read a different config file after the restart.
    const { args } = withArgv(["bun", "src/cli.ts", "--config", "/tmp/x.toml", "--trust"], () => restartArgv("s"));
    expect(args).toContain("--config");
    expect(args).toContain("/tmp/x.toml");
    expect(args).toContain("--trust");
  });

  test("a flag value that looks like a selector is not eaten", () => {
    // `-c` only consumes a following non-flag token, so a value stays put.
    const { args } = withArgv(["bun", "src/cli.ts", "--theme", "dark"], () => restartArgv("s"));
    expect(args).toContain("dark");
  });

  test("the program prefix is not repeated for a from-source run", () => {
    const { command, args } = withArgv(["bun", "src/cli.ts", "-c", "x"], () => restartArgv("s"));
    // From source, execPath is bun and the script path leads the args — exactly
    // once, or the relaunch would try to run the CLI as its own argument.
    expect(command).toBe(process.execPath);
    const scriptCount = args.filter((a) => a.endsWith("cli.ts")).length;
    expect(scriptCount).toBeLessThanOrEqual(1);
  });
});

describe("the restart door", () => {
  test("no host registered: canRestart is false and the refusal is explainable", () => {
    // A piped run or a test has no TUI to tear down, so it must say so rather
    // than exec from under the caller.
    expect(canRestart()).toBe(false);
    expect(requestRestart("s")).toBe("restart is not available in this front end");
  });

  test("a registered host receives the session and can refuse", () => {
    let asked: string | null = null;
    setRestartHandler((id) => {
      asked = id;
      return "a turn is running";
    });
    expect(canRestart()).toBe(true);
    expect(requestRestart("sess9")).toBe("a turn is running");
    expect(asked as string | null).toBe("sess9");
  });

  test("null means the host accepted", () => {
    setRestartHandler(() => null);
    expect(requestRestart("s")).toBeNull();
  });
});
