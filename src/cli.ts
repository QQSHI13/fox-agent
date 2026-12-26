#!/usr/bin/env bun
/**
 * The entry point — and ONLY the entry point.
 *
 * A `fox` invocation splits in two: the questions that can be answered from
 * argv alone (`--version`, `--help`) and the application (a session, a turn, a
 * server). The application lives in ./app.ts and is imported ONLY once we know
 * this run needs it, because its static graph is the expensive part: the session
 * store (bun:sqlite), the turn loop, every tool, the whole slash-command surface.
 *
 * Before this split, cli.ts imported all of that at module scope, so answering
 * `--version` evaluated the entire agent first. Measured on the same machine:
 * a program that only parses argv and prints took 4.6ms, `fox --version` 16.4ms
 * — the difference was module evaluation for a run that never used any of it.
 *
 * So the rule for this file: no static import of app.ts, the store, the turn
 * loop, the tools or commands.ts. Only argv, the version constant, the command
 * registry and the error type — all of which are a few hundred bytes of code.
 */
import { parseArgv, type Parsed } from "./cli/argv.ts";
import { dirname } from "node:path";
import { VERSION } from "./core/version.ts";
import {
  commandHelp,
  usage,
  findCommand,
  pluginCommandHelp,
  suggestCommand,
  CLI_COMMANDS,
  MODE_COMMANDS,
} from "./cli/registry.ts";
import { registerBuiltins } from "./cli/builtins.ts";
import { ConfigError } from "./core/errors.ts";
import { printErr, stdoutColor } from "./cli/err.ts";

// re-exported so `fox help <cmd>` and the tests keep one import site
export { commandHelp, usage, parseArgv };

// The built-in commands exist as soon as this module is loaded, so `fox help
// <cmd>` works for anyone importing cli.ts — not only through the entry.
registerBuiltins();

/**
 * The plugin-provided CLI subcommands, loaded for the overview and for
 * `fox help <plugin-cmd>`. Behind a dynamic import and a catch: a broken plugin
 * must never take the help page down with it.
 */
async function loadPluginCommands(
  parsed: Parsed,
): Promise<{ name: string; description?: string }[]> {
  try {
    const { effectiveConfigPath, loadConfig } =
      await import("./core/config.ts");
    const { bundledPlugins, bundledDisabled } =
      await import("./plugins/bundled.ts");
    const { loadPlugins, setActivePlugins } = await import("./plugins/load.ts");
    const configPath = effectiveConfigPath(
      (parsed.flags.get("config") as string) || undefined,
    );
    const pcfg = loadConfig({
      cwd: process.cwd(),
      configPath,
    });
    const disabled = pcfg.disabledPlugins ?? [];
    const loaded = await loadPlugins(
      pcfg.plugins ?? [],
      dirname(configPath),
      disabled,
    );
    const all = [
      ...bundledPlugins().filter((p) => !bundledDisabled(p.name, disabled)),
      ...loaded.plugins,
    ];
    setActivePlugins(all);
    return all
      .filter((p) => p.cliCommand)
      .map((p) => ({
        name: p.cliCommand!.name,
        description: p.cliCommand!.description ?? `${p.name} subcommand`,
      }));
  } catch {
    /* plugin load failed — omit the section rather than break help */
    return [];
  }
}

/**
 * `--help` / `fox help [cmd]`. Answered here because it is the other question
 * that needs no session.
 */
async function printHelp(parsed: Parsed): Promise<void> {
  // `fox help <cmd>` documents one subcommand; `fox <cmd> --help` documents that
  // command too (the parser folds --help into a flag for a command it does not
  // know yet — a PLUGIN command, say — so the topic is rest[0]). Bare help is
  // the overview. `fox mini --help` reaches here with the mode word in `mode`
  // because json/mini/acp are consumed as flags, not rest entries.
  const topic =
    parsed.rest[0] === "help"
      ? parsed.rest[1]
      : (parsed.rest[0] ?? (parsed.flags.get("mode") as string | undefined));
  // `fox help --help`, `fox help -h` and `fox help help` all mean the overview
  if (!topic || topic === "help" || topic.startsWith("-")) {
    return console.log(usage(stdoutColor(), await loadPluginCommands(parsed)));
  }
  if (findCommand(topic) || MODE_COMMANDS.some((m) => m.name === topic)) {
    return console.log(commandHelp(topic, stdoutColor()));
  }

  const pluginCmds = await loadPluginCommands(parsed);
  const plugin = pluginCmds.find((c) => c.name === topic);
  if (plugin)
    return console.log(
      pluginCommandHelp(plugin.name, plugin.description, stdoutColor()),
    );
  // an unknown topic is a typo, not a request for the whole overview
  const names = [
    ...new Set([
      ...CLI_COMMANDS.flatMap((c) => [c.name, ...(c.aliases ?? [])]),
      ...MODE_COMMANDS.map((m) => m.name),
      "help",
    ]),
  ].sort();
  const near = suggestCommand(topic, names);
  printErr(
    [
      `unknown command '${topic}'`,
      near
        ? `  did you mean 'fox ${near}'?`
        : `  available commands: ${names.join(", ")}`,
      "  run 'fox --help' for the overview",
    ].join("\n"),
  );
  process.exitCode = 1;
}

async function entry(): Promise<void> {
  const parsed = parseArgv(process.argv.slice(2));

  // The shared MCP pool daemon (`mcp/pool.ts`). Its argv is internal — spawned by
  // another fox, never typed — so it is checked before anything else can reject
  // the flag, and it deliberately pulls in the MCP bridge alone: no app.ts, no
  // session store, no TUI.
  const poolPath = parsed.flags.get("mcp-pool");
  if (typeof poolPath === "string" && poolPath) {
    const { runPoolDaemon } = await import("./mcp/pool.ts");
    return runPoolDaemon(poolPath);
  }

  // The session owner daemon (owner/daemon.ts): internal argv, spawned by a
  // client, never typed — checked before the flag parser can reject it.
  const ownerPath = parsed.flags.get("owner-daemon");
  if (typeof ownerPath === "string" && ownerPath) {
    const { runOwnerDaemon } = await import("./owner/daemon.ts");
    return runOwnerDaemon(ownerPath);
  }

  // The two answers that need no application. Both return before app.ts is
  // imported, which is the whole point of this file.
  if (parsed.flags.get("version")) return console.log(VERSION);
  if (parsed.flags.get("help") || parsed.rest[0] === "help")
    return printHelp(parsed);

  // Everything else IS the application: evaluate its graph now, once.
  const { run } = await import("./app.ts");
  return run(parsed);
}

// .catch rather than top-level await: `bun build --bytecode` targets CJS, which
// has no TLA, and the pending handles inside run() keep the process alive the
// same way the await did. Guarded so tests can import parseArgv/commandHelp
// without launching the CLI.
if (import.meta.main) {
  entry().catch((e) => {
    if (e instanceof ConfigError) {
      printErr(e.message);
      process.exit(1);
    }
    throw e;
  });
}
