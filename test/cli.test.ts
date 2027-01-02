// Two things only the real entry point can prove, because both are about what
// happens *around* main(): a slash command passed to -p must not be sent to the
// model as a prompt, and a broken config must print one line rather than a stack
// trace. Both are exercised by spawning the CLI, with a base URL pointing at a
// closed port so any accidental provider call fails loudly instead of hanging.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stopOwner } from "./fixtures/owner.ts";

const CLI = join(import.meta.dir, "..", "src", "cli.ts");
let home: string;
let work: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "fox-cli-"));
  work = join(home, "work");
  mkdirSync(work, { recursive: true });
});

afterEach(async () => {
  // There is no in-process mode any more: a CLI run that reaches a turn spawns
  // the owner daemon for this tmp home, and it has no idle exit. Shut it down
  // over its socket before the home is deleted, or daemons pile up and their
  // open db/socket handles hold the directory (EBUSY on win32).
  await stopOwner(home);
});

function runCli(args: string[], env: Record<string, string> = {}) {
  const p = Bun.spawnSync([process.execPath, "run", CLI, ...args], {
    cwd: work,
    env: {
      ...process.env,
      FOX_AGENT_HOME: home,
      // BOTH: the subprocess reads its global config from FOX_AGENT_CONFIG when
      // set, else ~/.config — without this it would load the developer's real
      // config and a stray key there would leak into these assertions. Point it
      // at a path in the tmp home that does not exist (see CLAUDE.md).
      FOX_AGENT_CONFIG: join(home, "config.toml"),
      FOX_AGENT_API_KEY: "test-key",
      // a closed port: an unintended turn shows up as a connection error, and a
      // silently-passing test cannot be hiding a real provider call
      FOX_AGENT_BASE_URL: "http://127.0.0.1:1",
      FOX_AGENT_MODEL: "test-model",
      ...env,
    },
  });
  return {
    code: p.exitCode,
    out: p.stdout.toString(),
    err: p.stderr.toString(),
  };
}

describe("headless slash commands", () => {
  test("-p '/prune' runs the command instead of prompting the model", () => {
    const r = runCli(["-p", "/prune"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("nothing to prune");
    // the giveaway that it was sent as a prompt would be a provider error
    expect(r.out + r.err).not.toMatch(
      /ECONNREFUSED|fetch failed|Unable to connect/i,
    );
  }, 30_000);

  test("-p '/help' lists /prune", () => {
    const r = runCli(["-p", "/help"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("/prune");
  }, 30_000);

  test("a fresh install with no config file still runs plugin/help, not a config error", () => {
    // `fox plugin` / `fox --help` passed the DEFAULT config path as an explicit
    // --config, so a machine with no ~/.config/fox-agent/config.toml (every new
    // install) got "config file not found" and an empty plugin list.
    const fresh = join(home, "no-such-config.toml");
    const plugin = runCli(["plugin"], { FOX_AGENT_CONFIG: fresh });
    expect(plugin.code).toBe(0);
    expect(plugin.err).not.toContain("config file not found");
    expect(plugin.out).toContain("plugins (");
    const help = runCli(["--help"], { FOX_AGENT_CONFIG: fresh });
    expect(help.code).toBe(0);
    expect(help.err).not.toContain("config file not found");
    expect(help.out).toContain("subcommands");
    // an EXPLICIT --config that is missing is still an error
    const bad = runCli(["plugin", "--config", fresh], {});
    expect(bad.code).toBe(1);
    expect(bad.err).toContain("config file not found");
  }, 30_000);

  test("a failed -p turn writes nothing to stdout", () => {
    // console.error() in Bun writes its newline to STDOUT, so a piped
    // `fox -p ...` failure emitted a stray blank line ahead of the error block
    const r = runCli(["-p", "hello"], {
      FOX_AGENT_RETRY_LIMIT: "0",
      FOX_AGENT_REQUEST_TIMEOUT_MS: "2000",
    });
    expect(r.code).toBe(1);
    expect(r.out).toBe("");
    expect(r.err).toContain("fox-agent: ");
  }, 30_000);

  test("fox json -p runs the command as NDJSON, like --json", () => {
    const r = runCli(["json", "-p", "/usage"]);
    expect(r.code).toBe(0);
    const line = r.out
      .trim()
      .split("\n")
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .find((o) => o?.type === "command");
    expect(line).toBeTruthy();
    expect(line.output).toContain("billed");
  }, 30_000);

  test("a non-slash prompt does still reach the provider", () => {
    // the mirror image of the case above: proves the routing is a slash-only
    // branch and not an accidental short-circuit of every -p. Retries off, or
    // the backoff loop would keep hammering the closed port until the timeout.
    const r = runCli(["-p", "hello"], {
      FOX_AGENT_RETRY_LIMIT: "0",
      FOX_AGENT_REQUEST_TIMEOUT_MS: "2000",
    });
    expect(r.code).toBe(1);
    // a provider-level failure, reported by the CLI's error block (not a stack,
    // not "unknown command") — and with the next-step hint
    expect(r.err).toMatch(
      /provider timed out|ECONNREFUSED|fetch failed|Unable to connect|unknown provider/i,
    );
    expect(r.err).toContain("fox-agent: ");
    expect(r.err).not.toContain("unknown command");
    expect(r.err).not.toMatch(/\n\s+at .*:\d+:\d+/);
  }, 30_000);

  test("-p without a prompt reads the prompt from piped stdin", () => {
    // the usage says `[prompt]` is optional; bare `-p` used to die with
    // "-p needs a value" instead of reading stdin
    const p = Bun.spawnSync([process.execPath, "run", CLI, "-p"], {
      cwd: work,
      stdin: Buffer.from("/usage\n"),
      env: {
        ...process.env,
        FOX_AGENT_HOME: home,
        FOX_AGENT_CONFIG: join(home, "config.toml"),
        FOX_AGENT_API_KEY: "test-key",
        FOX_AGENT_BASE_URL: "http://127.0.0.1:1",
        FOX_AGENT_MODEL: "test-model",
      },
    });
    expect(p.exitCode).toBe(0);
    expect(p.stdout.toString()).toContain("billed");
  }, 30_000);

  test("-p with an empty piped stdin exits 1 with one clean error, no stack", () => {
    // `fox -p < /dev/null` used to fall into plainLoop and crash with a
    // ReadableStream TypeError; it must say what was missing instead
    const p = Bun.spawnSync([process.execPath, "run", CLI, "-p"], {
      cwd: work,
      stdin: Buffer.from(""),
      env: {
        ...process.env,
        FOX_AGENT_HOME: home,
        FOX_AGENT_CONFIG: join(home, "config.toml"),
        FOX_AGENT_API_KEY: "test-key",
        FOX_AGENT_BASE_URL: "http://127.0.0.1:1",
        FOX_AGENT_MODEL: "test-model",
      },
    });
    expect(p.exitCode).toBe(1);
    const err = p.stderr.toString();
    expect(err).toContain("no prompt given and stdin is empty");
    expect(err).toContain("fox -p");
    expect(err).not.toMatch(/TypeError|ReadableStream|\n\s+at /);
  }, 30_000);

  test("gateway --status answers without starting a daemon", () => {
    // `--status` used to go through connectOrSpawnOwner, so asking whether the
    // gateway was running started an owner daemon — and left it running.
    const r = runCli(["gateway", "--status"]);
    expect(r.code).toBe(0);
    expect(r.out.trim()).toBe("gateway is not running");
    expect(existsSync(join(home, "owner.sock"))).toBe(false);
  }, 30_000);
});

/** stderr with ANSI removed, as a list of non-empty lines */
function errLines(err: string): string[] {
  return err
    .replace(/\[[0-9;]*m/g, "")
    .split("\n")
    .filter((l) => l.trim() !== "");
}

describe("config failures are one-liners", () => {
  test("malformed TOML names the file and exits 1", () => {
    const bad = join(home, "bad.toml");
    writeFileSync(bad, 'model = "unterminated\n');
    const r = runCli(["--config", bad, "-p", "hi"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("invalid TOML");
    expect(r.err).toContain(bad);
    // An uncaught throw prints Bun's source-quoted dump — the offending lines of
    // config.ts, a stack, and the Bun version — which buries the one fact the
    // user needs. Exactly one line of stderr is the whole point of catching it.
    const lines = errLines(r.err);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.startsWith("fox-agent: ")).toBe(true);
  }, 30_000);

  test("a stale .fox.json explains the rename instead of being ignored", () => {
    writeFileSync(join(work, ".fox.json"), JSON.stringify({ model: "old" }));
    const r = runCli(["-p", "hi"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain(".fox.json");
    expect(r.err).toContain("fox-agent.toml");
    expect(errLines(r.err)).toHaveLength(1);
  }, 30_000);
});

describe("argv parsing", () => {
  test("subcommand flags reach their handler instead of dying in the parser", async () => {
    const { parseArgv } = await import("../src/cli.ts");
    expect(parseArgv(["upgrade", "--beta"]).rest).toEqual([
      "upgrade",
      "--beta",
    ]);
    expect(parseArgv(["upgrade", "--help"]).rest).toEqual([
      "upgrade",
      "--help",
    ]);
    expect(parseArgv(["ls", "--help"]).rest).toEqual(["ls", "--help"]);
    expect(parseArgv(["-p", "x"]).flags.get("print")).toBe("x");
    expect(parseArgv(["json", "-p", "x"]).flags.get("json")).toBe(true);
  });

  // Regression: `--compact-at` was accepted by the parser and read by nobody,
  // while the two flags app.ts actually reads (`--compact-warn-at`,
  // `--compact-ctx-only-at`) were rejected as unknown. The documented flag did
  // nothing and the working ones were unreachable.
  test("the compaction-rail flags the app reads are the ones the parser accepts", async () => {
    const { parseArgv } = await import("../src/cli.ts");
    expect(
      parseArgv(["--compact-warn-at", "0.7"]).flags.get("compact-warn-at"),
    ).toBe("0.7");
    expect(
      parseArgv(["--compact-ctx-only-at", "0.95"]).flags.get(
        "compact-ctx-only-at",
      ),
    ).toBe("0.95");
    // the dead spelling is gone; it must not be silently accepted again
    expect(() => parseArgv(["--compact-at", "0.7"])).toThrow();
  });

  test("unknown flags still throw instead of running something unintended", async () => {
    const { parseArgv } = await import("../src/cli.ts");
    const { ConfigError } = await import("../src/core/errors.ts");
    // flag-first order was never supported: the usage documents flag-after
    expect(() => parseArgv(["--beta", "upgrade"])).toThrow(ConfigError);
    // and a typo after a subcommand is still caught, not swallowed
    expect(() => parseArgv(["ls", "--jsno"])).toThrow(ConfigError);
    expect(() => parseArgv(["--frobnicate"])).toThrow(ConfigError);
  });

  test("misplaced subcommand flags explain the fix and stay plain when piped", async () => {
    const { parseArgv } = await import("../src/cli.ts");
    expect(() => parseArgv(["--beta", "upgrade"])).toThrow(
      "flags for a subcommand go after it: fox upgrade --beta",
    );
    const r = runCli(["--beta", "upgrade"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("fox-agent: unknown flag --beta for fox");
    expect(r.err).toContain("fox upgrade --beta");
    expect(r.err).toContain("known flags:");
    expect(r.err).not.toContain("\x1b[");
  }, 30_000);

  test("error formatting colorizes only on request: bold red prefix, dim hint", async () => {
    const { formatErr } = await import("../src/cli/err.ts");
    const msg = "unknown command 'upgrad'\n  did you mean 'fox upgrade'?";
    expect(formatErr(msg, false)).toBe(`fox-agent: ${msg}`);
    const colored = formatErr(msg, true);
    expect(colored).toStartWith(
      "\x1b[1;31mfox-agent:\x1b[0m unknown command 'upgrad'",
    );
    expect(colored).toContain("\x1b[2m  did you mean 'fox upgrade'?\x1b[0m");
    expect(formatErr("fox-agent: boom", false)).toBe("fox-agent: boom");
  });

  test("per-command help documents the command, unknown topics fall back", async () => {
    const { commandHelp } = await import("../src/cli.ts");
    expect(commandHelp("upgrade")).toContain("fox upgrade [--beta|<version>]");
    expect(commandHelp("plugin")).toContain("fox plugin [on|off|add|rm|info");
    expect(commandHelp("nope")).toContain("usage: fox");
  });

  test("fox help <cmd> prints the command help via spawn", () => {
    const r = runCli(["help", "upgrade"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("fox upgrade [--beta|<version>]");
  }, 30_000);
});

describe("upgrade auth", () => {
  test("githubHeaders honors GITHUB_TOKEN/GH_TOKEN, preferring GITHUB_TOKEN", async () => {
    const { githubHeaders } = await import("../src/core/upgrade.ts");
    const prevG = process.env.GITHUB_TOKEN;
    const prevH = process.env.GH_TOKEN;
    delete process.env.GITHUB_TOKEN;
    delete process.env.GH_TOKEN;
    try {
      expect(githubHeaders().Authorization).toBeUndefined();
      expect(githubHeaders()["User-Agent"]).toMatch(/^fox-agent\//);
      process.env.GH_TOKEN = "gh-x";
      expect(githubHeaders().Authorization).toBe("Bearer gh-x");
      process.env.GITHUB_TOKEN = "ghu-y";
      expect(githubHeaders().Authorization).toBe("Bearer ghu-y");
    } finally {
      if (prevG === undefined) delete process.env.GITHUB_TOKEN;
      else process.env.GITHUB_TOKEN = prevG;
      if (prevH === undefined) delete process.env.GH_TOKEN;
      else process.env.GH_TOKEN = prevH;
    }
  });
});

describe("session selection from the CLI", () => {
  test("`fox ls` renders the same list `/sessions` prints", () => {
    // one session to list, made by a headless command that touches the store
    runCli(["-p", "/usage"]);
    const r = runCli(["ls"]);
    expect(r.code).toBe(0);
    expect(r.out.trim()).not.toBe("");
    // the old `ls` had its own loop over created_at and disagreed with every
    // other listing about ordering; now both go through formatSessionList
    expect(r.out).toContain("tok");
    expect(r.out).toContain(work);
  }, 30_000);

  test("`ls` with nothing to show says so rather than printing blank", () => {
    const r = runCli(["ls"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("(no sessions)");
  }, 30_000);

  test("-c without a tty still resumes the latest session in this directory", () => {
    // spawnSync gives no tty, which is the standing constraint: -c has to answer
    // without a keypress under -p and in pipes
    runCli(["-p", "/usage"]);
    const first = runCli(["ls"]).out.trim().split(/\s+/)[1];
    const r = runCli(["-c", "-p", "/usage"]);
    expect(r.code).toBe(0);
    expect(r.err).toContain(`resuming ${first}`);
  }, 30_000);

  test("-c in a directory with no history exits 1 and says why", () => {
    const r = runCli(["-c", "-p", "/usage"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("no previous session in this directory");
    // the message plus its next-step hint, never a stack trace
    expect(errLines(r.err)).toHaveLength(2);
    expect(errLines(r.err)[1]).toContain("fox ls");
  }, 30_000);

  test("-c takes a list index or id, and rejects an unknown one", () => {
    runCli(["-p", "/usage"]);
    const first = runCli(["ls"]).out.trim().split(/\s+/)[1];
    // index 1 = most recent — same numbering /sessions and /delete use
    const byIndex = runCli(["-c", "1", "-p", "/usage"]);
    expect(byIndex.code).toBe(0);
    expect(byIndex.err).toContain(`resuming ${first}`);
    const byId = runCli(["-c", first, "-p", "/usage"]);
    expect(byId.code).toBe(0);
    const bad = runCli(["-c", "999", "-p", "/usage"]);
    expect(bad.code).toBe(1);
    expect(bad.err).toContain("no session '999'");
  }, 30_000);

  test("an unknown subcommand exits 1 instead of opening the TUI", () => {
    const r = runCli(["frobnicate"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("unknown command 'frobnicate'");
    expect(r.err).toContain("available commands:");
    expect(r.err).not.toContain("\x1b[");
  }, 30_000);

  test("a near-miss subcommand suggests the real one", () => {
    const r = runCli(["upgrad"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("unknown command 'upgrad'");
    expect(r.err).toContain("did you mean 'fox upgrade'?");
  }, 30_000);

  test("ambiguous and unknown -c selectors list candidates and the next step", () => {
    runCli(["-p", "/usage"]);
    runCli(["-p", "/usage"]);
    const missing = runCli(["-c", "999", "-p", "/usage"]);
    expect(missing.code).toBe(1);
    expect(missing.err).toContain("no session '999'");
    expect(missing.err).toContain("fox ls");
    expect(missing.err).not.toContain("\x1b[");
  }, 30_000);

  test("malformed flag values name the flag and what it accepts", async () => {
    const { parseArgv } = await import("../src/cli.ts");
    expect(() => parseArgv(["--model"])).toThrow(
      /--model needs a value \(e\.g\. --model <value>\)/,
    );
    expect(() => parseArgv(["--compact-warn-at", "2"])).toThrow(
      /--compact-warn-at expects a fraction between 0 and 1, got '2'/,
    );
    expect(() => parseArgv(["--compact-ctx-only-at", "0"])).toThrow(
      /expects a fraction between 0 and 1/,
    );
    expect(() => parseArgv(["--max-steps", "abc"])).toThrow(
      /--max-steps expects a whole number, got 'abc'/,
    );
    expect(() => parseArgv(["--retry-limit", "-1"])).toThrow(
      /--retry-limit expects a non-negative number, got '-1'/,
    );
    const badFraction = runCli(["--compact-warn-at", "2", "-p", "/usage"]);
    expect(badFraction.code).toBe(1);
    expect(badFraction.err).toContain(
      "--compact-warn-at expects a fraction between 0 and 1",
    );
    expect(badFraction.err).toContain("for example --compact-warn-at 0.8");
    expect(badFraction.err).not.toContain("\x1b[");
  }, 30_000);

  test("missing flag value names the flag and stays plain when piped", () => {
    const r = runCli(["--config"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("--config needs a value");
    expect(r.err).not.toContain("\x1b[");
  }, 30_000);

  test("error hints attach to the known failure shapes and stay plain", async () => {
    const { formatErr, hintsFor } = await import("../src/cli/err.ts");
    const noKey = formatErr(
      "no API key configured — use /login, or set FOX_AGENT_API_KEY",
      false,
    );
    expect(noKey).toContain("fox-agent: no API key configured");
    expect(
      hintsFor("no API key configured — use /login, or set FOX_AGENT_API_KEY"),
    ).toHaveLength(0);
    expect(hintsFor("no API key configured")).toContain(
      "run /login inside a session, or export FOX_AGENT_API_KEY",
    );
    expect(hintsFor("invalid api key")).toContain(
      "check the API key and profile with /login",
    );
    expect(hintsFor("a turn is already running for this session")).toContain(
      "wait for it to finish, or fork the session with /fork",
    );
    expect(hintsFor("the owner daemon restarted mid-turn")).toContain(
      "restart the owner daemon: pkill -f -- --owner-daemon, then retry",
    );
    expect(hintsFor("fetch failed: ECONNREFUSED")).toContain(
      "check baseUrl / FOX_AGENT_BASE_URL and your network",
    );
    expect(
      hintsFor(
        "unknown flag --beta for fox\n  known flags: --request-timeout-ms, --model",
      ),
    ).toHaveLength(0);
    const block = formatErr("no API key configured", false);
    expect(block).toBe(
      "fox-agent: no API key configured\n  run /login inside a session, or export FOX_AGENT_API_KEY",
    );
    expect(block).not.toContain("\x1b[");
    const colorBlock = formatErr("no API key configured", true);
    expect(colorBlock).toStartWith(
      "\x1b[1;31mfox-agent:\x1b[0m no API key configured",
    );
    expect(colorBlock).toContain(
      "\x1b[2m  run /login inside a session, or export FOX_AGENT_API_KEY\x1b[0m",
    );
  });

  test("`fox ls` renders an aligned table whose columns line up", async () => {
    const { formatSessionList } = await import("../src/commands.ts");
    const now = Date.now();
    const items = [
      {
        index: 1,
        id: "sess_abcdef123456",
        label: "~/projects/fox-agent",
        title: null,
        cwd: "/x",
        model: "gpt-4o-mini",
        tokens: 1234,
        preview: "fix the tests",
        updatedAt: now - 180_000,
        current: true,
      },
      {
        index: 2,
        id: "sess_z9",
        label: "/tmp/work",
        title: null,
        cwd: "/tmp/work",
        model: "claude-sonnet-4",
        tokens: 987654,
        preview: "",
        updatedAt: now - 86_400_000,
        current: false,
      },
    ];
    const plain = formatSessionList(items);
    const rows = plain.split("\n");
    expect(rows).toHaveLength(2);
    // marker + id + age + tokens sit at the same column on both rows
    const colOf = (row: string, needle: string) => row.indexOf(needle);
    expect(colOf(rows[1]!, "sess_z9")).toBe(
      colOf(rows[0]!, "sess_abcdef123456"),
    );
    expect(colOf(rows[1]!, "tok")).toBe(colOf(rows[0]!, "tok"));
    expect(colOf(rows[1]!, "/tmp/work")).toBe(
      colOf(rows[0]!, "~/projects/fox-agent"),
    );
    expect(plain).not.toContain("\x1b[");
    const color = formatSessionList(items, { color: true });
    expect(color).toContain("\x1b[32m* 1\x1b[0m"); // green current marker
    expect(color).toContain("\x1b[36msess_abcdef123456\x1b[0m"); // cyan id
    expect(color).toContain("\x1b[33mgpt-4o-mini"); // yellow model
    expect(color).toContain("\x1b[2m3m ago\x1b[0m"); // dim age
  });

  test("plugin output uses ASCII status markers and colors only when asked", async () => {
    const { pluginListText, pluginInfoText, pluginSetEnabled } =
      await import("../src/commands.ts");
    const cfgPath = join(home, "config.toml");
    writeFileSync(cfgPath, "");
    const { loadConfig } = await import("../src/core/config.ts");
    const cfg = loadConfig(
      { cwd: work, configPath: cfgPath },
      { FOX_AGENT_MODEL: "test-model", FOX_AGENT_API_KEY: "k" },
    );
    const ctx = { config: cfg, configPath: cfgPath };
    const plainList = await pluginListText(ctx);
    expect(plainList).toContain("plugins (15 on, 0 off):");
    expect(plainList).toContain("✓ on");
    expect(plainList).not.toContain("\x1b[");
    const plainInfo = await pluginInfoText(ctx, "pty");
    expect(plainInfo).toContain("bundled:pty — ✓ on");
    const off = await pluginSetEnabled(ctx, "pty", false);
    expect(off).toContain("· pty off");
    expect(off).not.toContain("\x1b[");
    const listOff = await pluginListText({
      config: loadConfig({ cwd: work, configPath: cfgPath }, {}),
      configPath: cfgPath,
    });
    expect(listOff).toContain("· off");
    const coloredList = await pluginListText({ ...ctx, color: true });
    expect(coloredList).toContain("\x1b[32m✓ on");
    const on = await pluginSetEnabled(
      {
        config: loadConfig({ cwd: work, configPath: cfgPath }, {}),
        configPath: cfgPath,
        color: true,
      },
      "pty",
      true,
    );
    expect(on).toContain("✓ pty on");
    expect(on).toContain("\x1b[32m");
  }, 30_000);

  test("fox plugin subcommands report missing names and unknown actions on stderr", () => {
    const emptyCfg = join(home, "plugin-config.toml");
    writeFileSync(emptyCfg, "");
    const missing = runCli(["plugin", "on"], { FOX_AGENT_CONFIG: emptyCfg });
    expect(missing.code).toBe(1);
    expect(missing.err).toContain("fox plugin on needs a plugin name");
    expect(missing.err).not.toContain("\x1b[");
    const unknown = runCli(["plugin", "wat"], { FOX_AGENT_CONFIG: emptyCfg });
    expect(unknown.code).toBe(1);
    expect(unknown.err).toContain("unknown plugin action 'wat'");
    expect(unknown.err).toContain("available: on, off, add, rm, info");
    const info = runCli(["plugin", "info", "pty"], {
      FOX_AGENT_CONFIG: emptyCfg,
    });
    expect(info.code).toBe(0);
    expect(info.out).toContain("bundled:pty — ✓ on");
    expect(info.out).not.toContain("\x1b[");
  }, 30_000);

  test("help documents -c's optional selector and no longer mentions /resume or --last", () => {
    const r = runCli(["help"]);
    expect(r.code).toBe(0);
    expect(r.out).not.toContain("--last");
    expect(r.out).toMatch(/-c, --continue \[n\|id\]/);
    expect(r.out).not.toContain("/resume");
  }, 30_000);

  test("help is organized into named sections with aligned columns and examples", () => {
    const r = runCli(["--help"]);
    expect(r.code).toBe(0);
    for (const heading of [
      "usage",
      "common commands",
      "headless",
      "subcommands",
      "options",
      "environment",
      "examples",
    ]) {
      expect(r.out).toContain(heading);
    }
    expect(r.out).toContain('fox -p "fix the tests"');
    expect(r.out).toContain("fox -c 2");
    expect(r.out).toContain("fox ls");
    expect(r.out).toContain("fox help upgrade");
    expect(r.out).toContain("https://qqshi13.github.io/fox-agent/");
    // piped output is byte-plain
    expect(r.out).not.toContain("\x1b[");
  }, 30_000);

  test("colored help and per-command help paint only when asked", async () => {
    const { usage, commandHelp } = await import("../src/cli.ts");
    const plain = usage(false);
    const color = usage(true);
    expect(plain).not.toContain("\x1b[");
    expect(color).toContain("\x1b[1;36m"); // bold cyan: headings + command names
    expect(color).toContain("\x1b[1m"); // bold flags
    expect(color).toContain("\x1b[33m"); // yellow placeholders
    expect(color).toContain("\x1b[2m"); // dim descriptions
    const plainCmd = commandHelp("upgrade", false);
    const colorCmd = commandHelp("upgrade", true);
    expect(plainCmd).toContain("usage: fox upgrade [--beta|<version>]");
    expect(plainCmd).not.toContain("\x1b[");
    expect(colorCmd).toContain("\x1b[1;36mfox upgrade");
    expect(colorCmd).toContain("\x1b[33m[--beta|<version>]");
    // flags mentioned in the prose body are bold too
    expect(commandHelp("mini", true)).toContain("\x1b[1m--no-tui");
  });

  test("--version is a single bare version line", () => {
    const r = runCli(["--version"]);
    expect(r.code).toBe(0);
    expect(r.out.trim()).toMatch(/^\d+\.\d+\.\d+/);
    expect(r.out.trim().split("\n")).toHaveLength(1);
    expect(r.err).toBe("");
    // -v is the same answer
    expect(runCli(["-v"]).out).toBe(r.out);
  }, 30_000);

  test("help covers the mode spellings (mini/json/acp) and lists them in the overview", () => {
    const overview = runCli(["--help"]);
    expect(overview.out).toContain("see: fox mini");
    expect(overview.out).toMatch(/^\s+mini\s/m);
    expect(overview.out).toMatch(/^\s+json\s/m);
    expect(overview.out).toMatch(/^\s+acp\s/m);
    for (const mode of ["mini", "json", "acp"]) {
      const byHelp = runCli(["help", mode]);
      expect(byHelp.code).toBe(0);
      expect(byHelp.out).toContain(`usage: fox ${mode}`);
      // `fox <mode> --help` answers the same page: the parser folds the mode
      // word into a flag, so the topic has to come from somewhere else
      const byFlag = runCli([mode, "--help"]);
      expect(byFlag.code).toBe(0);
      expect(byFlag.out).toContain(`usage: fox ${mode}`);
    }
  }, 30_000);

  test("an unknown help topic is an error with a suggestion, not the whole overview", () => {
    const typo = runCli(["help", "upgrad"]);
    expect(typo.code).toBe(1);
    expect(typo.out).toBe("");
    expect(typo.err).toContain("unknown command 'upgrad'");
    expect(typo.err).toContain("did you mean 'fox upgrade'?");
    const nope = runCli(["help", "nope"]);
    expect(nope.code).toBe(1);
    expect(nope.err).toContain("unknown command 'nope'");
    expect(nope.err).toContain("available commands:");
    expect(nope.err).toContain("fox --help");
    // `help help` / `help --help` mean the overview, not an error
    expect(runCli(["help", "help"]).code).toBe(0);
    expect(runCli(["help", "help"]).out).toContain("usage");
    expect(runCli(["help", "--help"]).code).toBe(0);
  }, 30_000);

  test("-p --help shows the overview instead of sending '--help' as a prompt", () => {
    const r = runCli(["-p", "--help"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("common commands");
    // a session would have printed `new session <id>` on stderr and a `❯` prompt
    expect(r.err).not.toMatch(/new session /);
    expect(r.out).not.toContain("❯");
  }, 30_000);

  test("--base-url rejects a non-URL at the command line instead of mid-turn", async () => {
    const { parseArgv } = await import("../src/cli.ts");
    expect(() => parseArgv(["--base-url", "nope"])).toThrow(
      /--base-url expects an http\(s\) URL, got 'nope'/,
    );
    expect(
      parseArgv(["--base-url", "https://x.test/v1"]).flags.get("base-url"),
    ).toBe("https://x.test/v1");
    const r = runCli(["--base-url", "nope", "-p", "/usage"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("--base-url expects an http(s) URL");
    expect(r.err).toContain("for example --base-url https://api.openai.com/v1");
    expect(r.err).not.toContain("\x1b[");
  }, 30_000);

  test("a bad flag after a subcommand names what that subcommand accepts", () => {
    const r = runCli(["ls", "--jsno"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("unknown flag --jsno for fox ls");
    expect(r.err).toContain("fox ls accepts: --help");
    expect(r.err).toContain("fox ls --help");
    // the global flag list is not what `ls` accepts — it must not be offered as if it were
    expect(r.err).not.toContain("--request-timeout-ms");
  }, 30_000);

  test("plugin management refusals exit 1 on stderr, not 0 on stdout", () => {
    const cfgPath = join(home, "plugin-refusal.toml");
    writeFileSync(cfgPath, "");
    for (const args of [
      ["plugin", "on", "notaplugin"],
      ["plugin", "info", "notaplugin"],
      ["plugin", "rm", "notaplugin"],
    ]) {
      const r = runCli(args, { FOX_AGENT_CONFIG: cfgPath });
      expect(r.code).toBe(1);
      expect(r.out).toBe("");
      expect(r.err).toContain("unknown plugin");
    }
    const add = runCli(["plugin", "add", join(home, "missing-plugin.ts")], {
      FOX_AGENT_CONFIG: cfgPath,
    });
    expect(add.code).toBe(1);
    expect(add.out).toBe("");
    expect(add.err).toContain("cannot install");
  }, 30_000);

  test("export and import with no argument explain what is missing and exit 1", () => {
    const exp = runCli(["export"]);
    expect(exp.code).toBe(1);
    expect(exp.err).toContain("fox export needs a session id");
    expect(exp.err).toContain("fox export current");
    const imp = runCli(["import"]);
    expect(imp.code).toBe(1);
    expect(imp.err).toContain("fox import needs a .zip path");
  }, 30_000);

  test("NO_COLOR disables help/error color even with an empty value", async () => {
    const { stdoutColor, stderrColor } = await import("../src/cli/err.ts");
    const prevOut = Object.getOwnPropertyDescriptor(process.stdout, "isTTY");
    const prevErr = Object.getOwnPropertyDescriptor(process.stderr, "isTTY");
    const prevNoColor = process.env.NO_COLOR;
    const setTty = (stream: NodeJS.WriteStream) =>
      Object.defineProperty(stream, "isTTY", {
        value: true,
        configurable: true,
      });
    try {
      setTty(process.stdout);
      setTty(process.stderr);
      delete process.env.NO_COLOR;
      expect(stdoutColor()).toBe(true);
      expect(stderrColor()).toBe(true);
      // no-color.org: ANY value, including the empty string, disables color
      process.env.NO_COLOR = "1";
      expect(stdoutColor()).toBe(false);
      expect(stderrColor()).toBe(false);
      process.env.NO_COLOR = "";
      expect(stdoutColor()).toBe(false);
      expect(stderrColor()).toBe(false);
    } finally {
      if (prevOut) Object.defineProperty(process.stdout, "isTTY", prevOut);
      else delete (process.stdout as unknown as Record<string, unknown>).isTTY;
      if (prevErr) Object.defineProperty(process.stderr, "isTTY", prevErr);
      else delete (process.stderr as unknown as Record<string, unknown>).isTTY;
      if (prevNoColor === undefined) delete process.env.NO_COLOR;
      else process.env.NO_COLOR = prevNoColor;
    }
  });
});
