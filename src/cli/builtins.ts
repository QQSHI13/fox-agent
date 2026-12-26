/**
 * The built-in CLI commands, registered into the table in `registry.ts`.
 *
 * Each command owns its own name, aliases, summary, help text and behavior —
 * adding a command means adding an entry HERE, not editing `cli.ts`.
 */
import { registerCommand, commandHelp, type CliCommand } from "./registry.ts";
import { errMsg } from "../core/errors.ts";
import { printErr, stdoutColor } from "./err.ts";
import { join } from "node:path";
import { VERSION } from "../core/version.ts";

// NOTE: nothing heavy is imported at module scope. This module is loaded by the
// ENTRY (cli.ts) to populate the command table, so a static `../store/db.ts`
// here would pull bun:sqlite into every `fox --version` run — the exact cost the
// entry/app split exists to avoid. The store and config load inside each run().

/**
 * commands.ts is loaded lazily: it pulls the TUI-facing command surface in, and
 * `fox --version` must not pay for it. The registry's own module stays light.
 */
async function cmds() {
  return await import("../commands.ts");
}

/** `fox <cmd> --help` — the shared guard every command uses. */
function wantsHelp(args: string[]): boolean {
  return args[0] === "--help" || args[0] === "-h";
}

const pluginCmd: CliCommand = {
  name: "plugin",
  aliases: ["plugins"],
  summary: "manage plugins without the TUI",
  help: `usage: fox plugin [on|off|add|rm|info <name>]

list plugins and switch them on/off without entering the TUI.
Names accept the short form (pty), the full form (bundled:pty), the
plugin's own name, or the configured path. (Also: fox plugins, /plugin.)`,
  async run({ args, flags }) {
    if (wantsHelp(args)) {
      console.log(commandHelp("plugin", stdoutColor()));
      return;
    }
    // plugin management without entering the TUI — same inventory and
    // verbs the /plugin slash command works through, in terminal colors
    try {
      const {
        cliColor,
        pluginAddPath,
        pluginInfoText,
        pluginListText,
        pluginRemovePath,
        pluginSetEnabled,
      } = await cmds();
      const { loadConfig, effectiveConfigPath } =
        await import("../core/config.ts");
      const flagPath = (flags.get("config") as string) || undefined;
      const configPath = effectiveConfigPath(flagPath);
      const pcfg = loadConfig({ cwd: process.cwd(), configPath });
      const [sub, ...words] = args;
      const name = words.join(" ");
      const color = cliColor();
      const ctx = { config: pcfg, configPath, color };
      // The plugin management helpers return their refusal as text (the slash
      // command in the TUI renders it inline). On the command line a refusal is
      // an error: stderr and exit 1, so a script can tell it from success.
      const show = (out: string) => {
        const plain = out.replace(/\x1b\[[0-9;]*m/g, "");
        if (
          /^(?:unknown plugin(?: file)?\b|cannot install\b|'[^']+' matches several plugins)/.test(
            plain,
          )
        ) {
          printErr(plain);
          process.exitCode = 1;
        } else console.log(out);
      };
      if (sub === "on" || sub === "off") {
        if (!name) {
          printErr(
            `fox plugin ${sub} needs a plugin name\n  run 'fox plugin' to list plugins`,
          );
          process.exitCode = 1;
          return;
        }
        show(await pluginSetEnabled(ctx, name, sub === "on"));
        return;
      }
      if (sub === "add") {
        if (!name) {
          printErr(
            "fox plugin add needs a plugin file\n  for example: fox plugin add ./my-plugin.ts",
          );
          process.exitCode = 1;
          return;
        }
        show(await pluginAddPath(ctx, name));
        return;
      }
      if (sub === "rm" || sub === "remove" || sub === "uninstall") {
        if (!name) {
          printErr(
            `fox plugin ${sub} needs a plugin name\n  run 'fox plugin' to list plugins`,
          );
          process.exitCode = 1;
          return;
        }
        show(await pluginRemovePath(ctx, name));
        return;
      }
      if (sub === "info") {
        if (!name) {
          printErr(
            "fox plugin info needs a plugin name\n  run 'fox plugin' to list plugins",
          );
          process.exitCode = 1;
          return;
        }
        show(await pluginInfoText(ctx, name));
        return;
      }
      if (sub === undefined) {
        console.log(await pluginListText(ctx));
        return;
      }
      printErr(
        `unknown plugin action '${sub}'\n  available: on, off, add, rm, info\n  run 'fox plugin' to list plugins`,
      );
      process.exitCode = 1;
    } catch (e) {
      printErr(errMsg(e));
      process.exitCode = 1;
    }
  },
};

const lsCmd: CliCommand = {
  name: "ls",
  summary: "list sessions",
  help: `usage: fox ls

list sessions, most recently worked-in first, across all directories.
Pass an index to resume it: fox -c 2 (or fox -c <id>).`,
  async run({ args }) {
    if (wantsHelp(args)) {
      console.log(commandHelp("ls", stdoutColor()));
      return;
    }
    try {
      // same renderer the TUI and `/sessions` use, so a session that looks stale
      // here looks stale there too — this used to be its own loop over
      // `created_at` and disagreed with every other listing about ordering
      const { cliColor, formatSessionList, sessionList } = await cmds();
      const { loadConfig } = await import("../core/config.ts");
      console.log(
        formatSessionList(
          sessionList({
            limit: loadConfig({ cwd: process.cwd() }).sessionListLimit,
          }),
          { color: cliColor() },
        ),
      );
    } catch (e) {
      printErr(errMsg(e));
      process.exitCode = 1;
    }
  },
};

const shareCmd: CliCommand = {
  name: "share",
  summary: "render this session as one offline HTML file",
  help: `usage: fox share [file]

render a session as a single offline HTML file you can open anywhere.`,
  async run({ args }) {
    if (wantsHelp(args)) {
      console.log(commandHelp("share", stdoutColor()));
      return;
    }
    try {
      const { shareSession } = await import("../store/share.ts");
      const { latestSessionFor } = await import("../store/db.ts");
      const target =
        args[0] === "current" || !args[0]
          ? latestSessionFor(process.cwd())?.id
          : args[0];
      if (!target) {
        printErr(
          `no session found for ${process.cwd()}\n  run 'fox ls' to list sessions, or pass a session id: fox share <id> [file]`,
        );
        process.exitCode = 1;
        return;
      }
      const out = args[1] || join(process.cwd(), `fox-session-${target}.html`);
      const r = shareSession(target, out);
      console.log(
        `shared ${target} -> ${r.path} (${(r.bytes / 1024).toFixed(0)} KB, ${r.messages} messages)`,
      );
    } catch (e) {
      printErr(errMsg(e));
      process.exitCode = 1;
    }
  },
};

const exportCmd: CliCommand = {
  name: "export",
  summary: "pack a session into a .zip to move to another device",
  help: `usage: fox export <session-id|current> [file]

pack a session's database into a .fox.zip you can move to any device
with fox-agent (scp, syncthing, a usb stick). Inside fox the same
command is /export. Import on the other machine: fox import <file>.`,
  async run({ args }) {
    if (wantsHelp(args)) {
      console.log(commandHelp("export", stdoutColor()));
      return;
    }
    if (!args[0]) {
      printErr(
        "fox export needs a session id\n  for example: fox export current  (or: fox export <session-id> [file])",
      );
      process.exitCode = 1;
      return;
    }
    const { exportSession } = await import("../store/transfer.ts");
    const { latestSessionFor } = await import("../store/db.ts");
    try {
      // "current" = this directory's latest session (the one `fox -c` resumes)
      const target =
        args[0] === "current" ? latestSessionFor(process.cwd())?.id : args[0];
      if (!target) {
        printErr(
          `no session found for ${process.cwd()}\n  run 'fox ls' to list sessions, or pass a session id: fox export <id> [file]`,
        );
        process.exitCode = 1;
        return;
      }
      const dest = await exportSession(target, args[1] || undefined, VERSION);
      console.log(`exported ${target} -> ${dest}`);
    } catch (e) {
      printErr(errMsg(e));
      process.exitCode = 1;
    }
  },
};

const importCmd: CliCommand = {
  name: "import",
  summary: "install a session .zip from another device",
  help: `usage: fox import <file.zip>

install a session exported from another device. It lands under its
own id and appears in fox ls / fox -c like a local session; an
existing session with the same id is replaced. Inside fox: /import.`,
  async run({ args }) {
    if (wantsHelp(args)) {
      console.log(commandHelp("import", stdoutColor()));
      return;
    }
    if (!args[0]) {
      printErr(
        "fox import needs a .zip path\n  for example: fox import ./fox-session-<id>.zip",
      );
      process.exitCode = 1;
      return;
    }
    const { importSession } = await import("../store/transfer.ts");
    try {
      const r = await importSession(args[0]);
      console.log(
        `${r.replaced ? "replaced" : "imported"} session ${r.id} (${r.messages} messages) — resume with: fox -c ${r.id}`,
      );
    } catch (e) {
      printErr(errMsg(e));
      process.exitCode = 1;
    }
  },
};

const upgradeCmd: CliCommand = {
  name: "upgrade",
  summary: "self-update from GitHub releases",
  help: `usage: fox upgrade [--beta|<version>]

bare: latest stable release; beta: newest release including betas;
a version installs that tag (e.g. fox upgrade 0.5.0-beta.1).
Downloads are SHA-256 verified; the previous binary is kept as .fox-previous.
GitHub API rate limits apply — set GITHUB_TOKEN (or GH_TOKEN) to raise them.`,
  async run({ args }) {
    if (wantsHelp(args)) {
      console.log(commandHelp("upgrade", stdoutColor()));
      return;
    }
    const sel = args[0];
    const opts: import("../core/upgrade.ts").UpgradeOptions =
      sel === "--beta" || sel === "beta"
        ? { beta: true }
        : sel
          ? { to: sel.replace(/^v/, "") }
          : {};
    try {
      const { upgrade } = await import("../core/upgrade.ts");
      const r = await upgrade(opts, console.log);
      console.log(
        r.changed
          ? `upgraded to v${r.version} — restart fox to run it`
          : `already on v${r.version}`,
      );
    } catch (e) {
      printErr(errMsg(e));
      process.exitCode = 1;
    }
  },
};

/** Register the built-in commands. Called once at startup. */
export function registerBuiltins(): void {
  for (const c of [
    pluginCmd,
    lsCmd,
    shareCmd,
    exportCmd,
    importCmd,
    upgradeCmd,
  ])
    registerCommand(c);
}
