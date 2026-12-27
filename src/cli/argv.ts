/**
 * argv parsing — the ONLY thing the entry needs before it knows whether this
 * run is a real task.
 *
 * Kept in its own module so the entry (cli.ts) and the application (app.ts) can
 * both use it without importing each other: `fox --version` must answer without
 * evaluating the store, the turn loop, the tools or the command surface, and a
 * cycle between entry and app would defeat that.
 *
 * Imports nothing but ConfigError — a parser that pulled the app in would be
 * paying for the whole program to reject a bad flag.
 */
import { ConfigError } from "../core/errors.ts";

export interface Parsed {
  flags: Map<string, string | boolean>;
  rest: string[];
}
/** First-position subcommands: flags after one belong to it, not to fox. */
const SUBCOMMANDS = new Set([
  "ls",
  "plugin",
  "plugins",
  "upgrade",
  "json",
  "mini",
  "acp",
  "help",
  "share",
  "export",
  "import",
  "gateway",
]);
/** Subcommand-specific flags (beyond --help/-h, which every subcommand takes). */
const SUBCOMMAND_FLAGS: Record<string, Set<string>> = {
  upgrade: new Set(["--beta"]),
  gateway: new Set(["--status", "--stop", "--open"]),
};
const SUBCOMMAND_VALUE_FLAGS: Record<string, Set<string>> = {
  gateway: new Set(["--port", "--hostname"]),
};

/** Numeric flags the parser can validate before the app ever sees them. */
const NUMBER_FLAGS: Record<
  string,
  { kind: "fraction" | "integer"; example: string }
> = {
  "--max-steps": { kind: "integer", example: "--max-steps 40" },
  "--retry-limit": { kind: "integer", example: "--retry-limit 3" },
  "--compact-warn-at": { kind: "fraction", example: "--compact-warn-at 0.8" },
  "--compact-ctx-only-at": {
    kind: "fraction",
    example: "--compact-ctx-only-at 0.9",
  },
  "--request-timeout-ms": {
    kind: "integer",
    example: "--request-timeout-ms 120000",
  },
  "--port": { kind: "integer", example: "--port 8080" },
};

/** The global flags, in a stable order (help, error listings). */
const GLOBAL_FLAGS = [
  "--model",
  "--provider",
  "--base-url",
  "--max-steps",
  "--retry-limit",
  "--compact-warn-at",
  "--compact-ctx-only-at",
  "--request-timeout-ms",
  "--config",
  "-c",
  "--continue",
  "--no-tui",
  "--json",
  "--acp",
  "--trust",
  "-p",
  "--print",
  "-h",
  "--help",
  "-v",
  "--version",
];

/** A value error's message: the first line names the flag, the rest says what is accepted. */
function badNumber(
  flag: string,
  raw: string,
  kind: "fraction" | "integer",
  example: string,
): ConfigError {
  if (kind === "fraction") {
    return new ConfigError(
      `${flag} expects a fraction between 0 and 1, got '${raw}'\n` +
        `  use a decimal in (0, 1], for example ${example}`,
    );
  }
  if (!/^-?\d+(?:\.\d+)?$/.test(raw.trim())) {
    return new ConfigError(
      `${flag} expects a whole number, got '${raw}'\n  for example ${example}`,
    );
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) {
    return new ConfigError(
      `${flag} expects a non-negative number, got '${raw}'\n  for example ${example}`,
    );
  }
  if (!Number.isInteger(n)) {
    return new ConfigError(
      `${flag} expects a whole number, got '${raw}'\n  for example ${example}`,
    );
  }
  return new ConfigError(`${flag} value '${raw}' is out of range`);
}

function validateNumber(flag: string, raw: string): void {
  const spec = NUMBER_FLAGS[flag];
  if (!spec) return;
  if (spec.kind === "fraction") {
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0 || n > 1)
      throw badNumber(flag, raw, spec.kind, spec.example);
    return;
  }
  if (!/^\d+$/.test(raw.trim()))
    throw badNumber(flag, raw, spec.kind, spec.example);
}

/** `--base-url` must be an http(s) URL; a bare word used to fail deep in a
 *  turn with an opaque internal error instead of at the command line. */
function validateBaseUrl(raw: string): void {
  if (!/^https?:\/\/\S+$/i.test(raw.trim())) {
    throw new ConfigError(
      `--base-url expects an http(s) URL, got '${raw}'\n` +
        `  for example --base-url https://api.openai.com/v1`,
    );
  }
}
export function parseArgv(argv: string[]): Parsed {
  const flags = new Map<string, string | boolean>();
  const rest: string[] = [];
  const VALUED = new Set([
    "--model",
    "--base-url",
    "--provider",
    "--max-steps",
    "--retry-limit",
    // The two rails that replaced automatic compaction (cbb5794). `--compact-at`
    // was parsed here but nothing ever read it, while app.ts read these two and
    // the parser rejected them — so the documented flag was a no-op and the
    // working ones were unreachable from the command line.
    "--compact-warn-at",
    "--compact-ctx-only-at",
    "--request-timeout-ms",
    "--config",
    "--port",
    "--hostname",
    "--owner-daemon",
  ]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-c" || a === "--continue") {
      // optionally followed by a session selector: `fox -c 2` or `fox -c <id>`.
      // A following flag is never the selector, so `-c -p '...'` still parses.
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("-")) {
        flags.set("continue", next);
        i++;
      } else flags.set("continue", true);
    } else if (a === "--no-tui") flags.set("no-tui", true);
    else if (a === "--json") flags.set("json", true);
    else if (a === "--acp") flags.set("acp", true);
    else if (a === "--trust") flags.set("trust", true);
    else if (a === "-h" || a === "--help") {
      // after a known subcommand this belongs to it (`fox upgrade --help`
      // documents upgrade); otherwise it is the global overview. Consuming it
      // globally first is what made every `fox <cmd> --help` print the wrong help.
      const sub = rest[0];
      if (sub !== undefined && SUBCOMMANDS.has(sub)) rest.push(a);
      else flags.set("help", true);
    } else if (a === "--version" || a === "-v") flags.set("version", true);
    else if (a === "-p" || a === "--print") {
      // `[prompt]` is optional: bare `-p` reads the prompt from piped stdin
      // (the usage says so, and `echo ... | fox -p` used to die with "-p needs
      // a value" instead). A following flag is never the prompt, so
      // `fox -p --help` asks for help instead of sending "--help" to the model.
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("-")) {
        flags.set("print", next);
        i++;
      } else flags.set("print", "");
    } else if (VALUED.has(a)) {
      const v = argv[++i];
      // a valued flag with no value is a usage error, not an empty override —
      // silently treating `--model` at end-of-argv as "" opened the TUI with a
      // bogus empty model instead of telling the user what was wrong
      if (v === undefined) {
        throw new ConfigError(
          `${a} needs a value (e.g. ${a} <value>)\n  run 'fox --help' for flag names and examples`,
        );
      }
      validateNumber(a, v);
      if (a === "--base-url") validateBaseUrl(v);
      flags.set(a.slice(2), v);
    } else if (!a.startsWith("-")) {
      // subcommand spellings for the headless modes read better than flags
      // and compose the same way (`fox json -p "..."`); first position only,
      // so e.g. a plugin literally named "mini" still installs and runs
      if (rest.length === 0 && (a === "json" || a === "mini" || a === "acp")) {
        flags.set(
          a === "json" ? "json" : a === "mini" ? "no-tui" : "acp",
          true,
        );
        // remembered so `fox mini --help` can document the spelling the user typed
        flags.set("mode", a);
      } else rest.push(a);
    } else {
      // after a known subcommand, --help/-h and that subcommand's own flags
      // belong to it (so `fox upgrade --beta` reaches the upgrade handler
      // instead of dying in the parser); anywhere else an unknown flag is
      // still a hard error, not a silent ignore
      const sub = rest[0];
      if (
        sub !== undefined &&
        SUBCOMMANDS.has(sub) &&
        (a === "--help" ||
          a === "-h" ||
          SUBCOMMAND_FLAGS[sub]?.has(a) ||
          SUBCOMMAND_VALUE_FLAGS[sub]?.has(a) ||
          [...(SUBCOMMAND_VALUE_FLAGS[sub] ?? [])].some((f) =>
            a.startsWith(`${f}=`),
          ))
      ) {
        rest.push(a);
      } else {
        // An unknown flag must SAY WHAT TO DO: which command rejected it, what
        // it accepts, and where the full list lives. "unknown flag -z" sent the
        // reader hunting for a flag that does not exist anywhere.
        const owner = Object.entries(SUBCOMMAND_FLAGS).find(([, own]) =>
          own.has(a),
        )?.[0];
        const misplaced =
          owner && sub !== owner
            ? `  flags for a subcommand go after it: fox ${owner} ${a}\n`
            : "";
        if (sub !== undefined && SUBCOMMANDS.has(sub)) {
          // A subcommand takes --help and its own flags only: list those, not
          // the whole global set as if this command accepted it.
          const own = ["--help", ...(SUBCOMMAND_FLAGS[sub] ?? [])].sort();
          throw new ConfigError(
            `unknown flag ${a} for fox ${sub}\n` +
              misplaced +
              `  fox ${sub} accepts: ${own.join(", ")}\n` +
              `  run fox ${sub} --help for details`,
          );
        }
        throw new ConfigError(
          `unknown flag ${a} for fox\n` +
            misplaced +
            `  known flags: ${GLOBAL_FLAGS.join(", ")}\n` +
            `  run fox --help for details`,
        );
      }
    }
  }
  return { flags, rest };
}
