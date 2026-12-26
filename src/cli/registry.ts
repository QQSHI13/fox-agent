/**
 * The CLI command registry — ONE table for every `fox <command>`.
 *
 * Before this, `src/cli.ts` dispatched with a chain of `parsed.rest[0] === "…"`
 * checks and kept a SECOND parallel map for the per-command help text. Adding a
 * command meant editing both, in a file that mixes dispatch with process
 * setup. This module is the single place a command lives: its name, aliases,
 * summary, help text, and what it does. `cli.ts` looks the name up and runs it;
 * plugin-provided commands join the SAME table, so a plugin's subcommand gets
 * help, usage listing and dispatch for free.
 */
import { VERSION } from "../core/version.ts";
import { cliStyle } from "./err.ts";

export interface CliCommandContext {
  /** the positional args AFTER the command name */
  args: string[];
  /** parsed flags (global + the command's own) */
  flags: Map<string, string | boolean>;
}

export interface CliCommand {
  /** the name the user types */
  name: string;
  /** other spellings that route here */
  aliases?: string[];
  /** one line, for the usage overview */
  summary: string;
  /** the full help text (`fox <cmd> --help`) */
  help: string;
  /** does this command want `--help` handled for it? (default: yes) */
  handlesHelp?: boolean;
  /** run it */
  run(ctx: CliCommandContext): Promise<void> | void;
}

/**
 * The built-in commands. Plugin commands are appended to this table at dispatch
 * time (see `registerCommand`), so a plugin's `fox gateway` is a first-class
 * command: listed in `fox --help`, documented by `fox help gateway`, and
 * dispatched by the same lookup.
 */
export const CLI_COMMANDS: CliCommand[] = [];

/** Register a command (used by the plugin loader and by tests). */
export function registerCommand(cmd: CliCommand): void {
  const i = CLI_COMMANDS.findIndex(
    (c) => c.name === cmd.name || (c.aliases ?? []).includes(cmd.name),
  );
  if (i >= 0) CLI_COMMANDS[i] = cmd;
  else CLI_COMMANDS.push(cmd);
}

/** Find a command by name or alias. */
export function findCommand(name: string | undefined): CliCommand | undefined {
  if (!name) return undefined;
  return CLI_COMMANDS.find(
    (c) => c.name === name || (c.aliases ?? []).includes(name),
  );
}

/** Nearest command name for a typo (prefix match or edit distance <= 2), or null. */
export function suggestCommand(
  input: string,
  candidates: string[],
): string | null {
  if (!input) return null;
  let best: { name: string; score: number } | undefined;
  for (const name of new Set(candidates)) {
    if (name === input) continue;
    let score: number;
    if (
      input.length >= 2 &&
      (name.startsWith(input) || input.startsWith(name))
    ) {
      score = 0;
    } else {
      // Levenshtein with early exit once the row exceeds 2
      const prev = Array.from({ length: input.length + 1 }, (_, i) => i);
      const cur = [...prev];
      let d = input.length;
      for (let i = 1; i <= name.length; i++) {
        cur[0] = i;
        for (let j = 1; j <= input.length; j++) {
          cur[j] = Math.min(
            cur[j - 1]! + 1,
            prev[j]! + 1,
            prev[j - 1]! + (input[j - 1] === name[i - 1] ? 0 : 1),
          );
        }
        prev.splice(0, prev.length, ...cur);
        d = Math.min(...cur);
        if (d > 2) break;
      }
      if (d > 2 || cur[input.length]! > 2) continue;
      score = cur[input.length]! + 1;
    }
    if (
      !best ||
      score < best.score ||
      (score === best.score && name.length < best.name.length)
    )
      best = { name, score };
  }
  return best?.name ?? null;
}

const DOCS_URL = "https://qqshi13.github.io/fox-agent/";

/**
 * The three mode spellings (`fox mini` / `fox json` / `fox acp`) are consumed by
 * the parser as flags, so they never become CliCommand table entries — but
 * they are first-class things a user asks `fox help <x>` about, and the
 * overview points at them ("see: fox json"). Documented here so those pointers
 * resolve instead of falling back to the overview.
 */
export const MODE_COMMANDS: { name: string; summary: string; help: string }[] =
  [
    {
      name: "mini",
      summary: "plain streaming REPL (same as --no-tui)",
      help: `usage: fox mini

plain streaming REPL in the terminal — no alternate screen, no markdown.
same as fox --no-tui. with piped input it runs one prompt and exits, like -p.`,
    },
    {
      name: "json",
      summary: "NDJSON agent events (same as --json)",
      help: `usage: fox json -p "<prompt>"

run one headless prompt and print agent events as NDJSON (one JSON object
per line) instead of text. same as fox --json. the prompt may also come from
stdin: echo "summarize this file" | fox json`,
    },
    {
      name: "acp",
      summary: "serve the Agent Client Protocol on stdio (same as --acp)",
      help: `usage: fox acp

serve the Agent Client Protocol on stdio for an editor or ACP client.
same as fox --acp. stdout is the protocol stream; diagnostics go to stderr.`,
    },
  ];

/** The styled help block shared by `commandHelp` and `pluginCommandHelp`. */
function helpBlock(help: string, color: boolean): string {
  const st = cliStyle(color);
  const out = help.split("\n").map((line, i) => {
    if (i === 0 && line.startsWith("usage:")) {
      const spec = line.slice("usage:".length).trimStart();
      const words = spec.split(/\s+/);
      // command words read as the action (bold cyan); editor/argument placeholders
      // read as fields (yellow) so the line scans by shape
      const head = words.slice(0, 2).join(" ");
      const tail = words.slice(2).join(" ");
      const styledTail =
        color && tail
          ? tail
              .split(" ")
              .map((w) => (/^[<[{]/.test(w) ? st.placeholder(w) : w))
              .join(" ")
          : tail;
      return `${st.dim("usage:")} ${st.action(head)}${styledTail ? ` ${styledTail}` : ""}`;
    }
    // an indented line that starts with an example invocation reads as a command
    if (color && /^\s+fox /.test(line)) return st.example(line);
    // inline `backticked` or 'quoted' literals stay plain: the help text is prose
    return color ? line.replace(/--[a-z][a-z0-9-]*/g, (m) => st.flag(m)) : line;
  });
  out.push("", st.dim(`run 'fox --help' for the overview · docs: ${DOCS_URL}`));
  return out.join("\n");
}

/** The help text for a command name (falls back to the overview). */
export function commandHelp(cmd: string, color = false): string {
  const c = findCommand(cmd);
  if (c) return helpBlock(c.help, color);
  const mode = MODE_COMMANDS.find((m) => m.name === cmd);
  if (mode) return helpBlock(mode.help, color);
  return `usage: fox <command> [args]\n\n${usage(color)}`;
}

/** `fox <plugin-cmd> --help` / `fox help <plugin-cmd>` for a plugin subcommand. */
export function pluginCommandHelp(
  name: string,
  description: string | undefined,
  color = false,
): string {
  return helpBlock(
    `usage: fox ${name} [args]\n\n${description ?? `provided by a plugin`}`,
    color,
  );
}

/** One aligned row set: `  spec  description` and an indented optional note. */
function renderTable(
  rows: { spec: string; desc: string; note?: string }[],
  styleSpec: (s: string) => string,
  styleDesc: (s: string) => string,
): string {
  const w = Math.max(...rows.map((r) => r.spec.length), 8);
  const indent = " ".repeat(4 + w);
  return rows
    .map((r) => {
      const gap = " ".repeat(w - r.spec.length + 2);
      const head = `  ${styleSpec(r.spec)}${gap}${styleDesc(r.desc)}`;
      return r.note ? `${head}\n${indent}${styleDesc(r.note)}` : head;
    })
    .join("\n");
}

/**
 * The overview. The subcommand list is GENERATED from the table, so a new
 * command shows up here without anyone editing this string.
 */
export function usage(
  color = false,
  pluginCommands: {
    name: string;
    description?: string;
    plugin?: boolean;
  }[] = [],
): string {
  const st = cliStyle(color);
  // commands read as actions (bold cyan), flags as options (bold), placeholders
  // as fields (yellow), descriptions as supporting text (dim). The shape of a
  // line says what kind of token it is before the words do.
  const cmdSpec = (s: string) => (color ? st.action(s) : s);
  const flagSpec = (spec: string) => {
    if (!color) return spec;
    const m = /^(.*?)(\s+[<[(].*)$/.exec(spec);
    const stylePlaceholders = (tail: string) =>
      tail.replace(/[<[(][^\])]*[\])]/g, (p) => st.placeholder(p));
    if (!m) return spec.startsWith("-") ? st.flag(spec) : st.dim(spec);
    const [, head, arg] = m;
    return `${head!.startsWith("-") ? st.flag(head!) : st.action(head!)}${stylePlaceholders(arg!)}`;
  };
  const desc = (s: string) => st.dim(s);

  const launch = renderTable(
    [
      { spec: "(no args)", desc: "open TUI in a new session bound to cwd" },
      {
        spec: "-c, --continue [n|id]",
        desc: "continue a session: latest, a 'fox ls' index, or an id",
        note: "(no argument + a real terminal opens the picker)",
      },
      { spec: "--no-tui", desc: "plain streaming mode (see: fox mini)" },
      {
        spec: "--trust",
        desc: "mark this directory trusted and skip the TUI trust prompt",
        note: "(trust = project fox-agent.toml / AGENTS.md may run code as you)",
      },
    ],
    flagSpec,
    desc,
  );

  const headless = renderTable(
    [
      {
        spec: "-p, --print [prompt]",
        desc: "run one prompt headless, print the answer, exit",
        note: "(prompt optional: reads stdin when omitted or piped)",
      },
      {
        spec: "--json",
        desc: "with -p: emit NDJSON agent events instead of text (see: fox json)",
      },
      {
        spec: "--acp",
        desc: "serve the Agent Client Protocol on stdio (see: fox acp)",
      },
    ],
    flagSpec,
    desc,
  );

  const options = renderTable(
    [
      { spec: "--model <id>", desc: "override model" },
      {
        spec: "--provider <p>",
        desc: "openai-compatible | openai-responses | anthropic | google | plugin name",
      },
      { spec: "--base-url <u>", desc: "override API base url (http/https)" },
      {
        spec: "--max-steps <n>",
        desc: "turn step cap (default 0 = unlimited)",
      },
      {
        spec: "--retry-limit <n>",
        desc: "provider retry attempts (default 3)",
      },
      {
        spec: "--compact-warn-at <f>",
        desc: "tell the agent to compact at this fraction of the window (default 0.8)",
      },
      {
        spec: "--compact-ctx-only-at <f>",
        desc: "disable every tool except ctx at this fraction (default 0.9)",
      },
      {
        spec: "--request-timeout-ms <n>",
        desc: "abort a provider request silent this long (default 120000, 0 = never)",
      },
      {
        spec: "--config <path>",
        desc: "global config file (default ~/.config/fox-agent/config.toml)",
      },
      {
        spec: "-h, --help",
        desc: "show this overview; fox <command> --help documents one command",
      },
      { spec: "-v, --version", desc: "print the version and exit" },
    ],
    flagSpec,
    desc,
  );

  const subcommands = renderTable(
    [
      ...CLI_COMMANDS.map((c) => ({ spec: c.name, desc: c.summary })),
      ...MODE_COMMANDS.map((m) => ({ spec: m.name, desc: m.summary })),
    ],
    cmdSpec,
    desc,
  );

  const pluginSection = pluginCommands.length
    ? `\n\n${st.heading("plugin commands")}\n${renderTable(
        pluginCommands.map((c) => ({
          spec: c.name,
          desc: c.description ?? `plugin: ${c.name}`,
        })),
        cmdSpec,
        desc,
      )}`
    : "";

  const env = renderTable(
    [
      {
        spec: "FOX_AGENT_API_KEY",
        desc: "provider key (or store one with /login)",
      },
      { spec: "FOX_AGENT_BASE_URL", desc: "provider endpoint override" },
      { spec: "FOX_AGENT_MODEL", desc: "model id override" },
      {
        spec: "FOX_AGENT_PROVIDER",
        desc: "wire format: openai-compatible | openai-responses | anthropic | google | plugin name",
      },
      { spec: "FOX_AGENT_CONFIG", desc: "global config file path override" },
      {
        spec: "FOX_AGENT_HOME",
        desc: "state directory for sessions, pty logs and docs",
      },
      {
        spec: "NO_COLOR",
        desc: "disable color when stdout/stderr is a terminal",
      },
    ],
    (s) => (color ? st.yellow(s) : s),
    desc,
  );

  const examples = [
    `  fox -p "fix the tests"`,
    `  fox -c 2`,
    `  fox ls`,
    `  fox mini`,
    `  fox help upgrade`,
  ]
    .map((l) => st.example(l))
    .join("\n");

  return `${st.b(`fox-agent v${VERSION}`)} — light coding harness with agent-controlled context

${st.heading("usage")}
  ${st.action("fox")} ${st.dim("[options]")} ${st.placeholder('[-p "prompt"]')}
  ${st.action("fox")} ${st.dim("<command>")} ${st.placeholder("[args]")}

${st.heading("common commands")}
${launch}

${st.heading("headless")}
${headless}

${st.heading("subcommands")}
${subcommands}${pluginSection}

${st.heading("options")}
${options}

${st.heading("environment")}
${env}

${st.heading("examples")}
${examples}

${st.dim(`docs: ${DOCS_URL} · inside a session: /help lists slash commands`)}`;
}
