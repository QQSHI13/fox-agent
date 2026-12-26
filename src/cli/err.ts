/**
 * CLI error and styling helpers — kept free of heavy imports so the entry
 * (cli.ts) can answer `--version`/`--help` and report a ConfigError without
 * evaluating app.ts, commands.ts or the store.
 *
 * Color is always opt-in through an explicit boolean (cliStyle) or the
 * TTY+NO_COLOR gates below; piped output stays byte-plain.
 */
export function stdoutColor(): boolean {
  // NO_COLOR is honored for any value, including the empty string (no-color.org)
  return !!process.stdout.isTTY && process.env.NO_COLOR === undefined;
}

export function stderrColor(): boolean {
  return !!process.stderr.isTTY && process.env.NO_COLOR === undefined;
}

export interface CliStyle {
  b: (s: string) => string;
  dim: (s: string) => string;
  cyan: (s: string) => string;
  yellow: (s: string) => string;
  green: (s: string) => string;
  red: (s: string) => string;
  gray: (s: string) => string;
  /** section heading: bold cyan, the one thing that scans first on a help page */
  heading: (s: string) => string;
  /** command/action word: bold cyan */
  action: (s: string) => string;
  /** flag-like token: bold */
  flag: (s: string) => string;
  /** editor/argument placeholder like <id> or [prompt]: yellow */
  placeholder: (s: string) => string;
  /** a whole example line: `fox` action-colored, args plain, quoted strings yellow */
  example: (s: string) => string;
}

/** The palette used by help, lists and CLI messages. Pure: takes its own flag. */
export function cliStyle(color: boolean): CliStyle {
  const p = (code: string) => (s: string) =>
    color ? `\x1b[${code}m${s}\x1b[0m` : s;
  const example = (line: string) => {
    if (!color) return line;
    // `fox` reads as the program (cyan bold); the rest keeps its shape, with
    // quoted prompts/yellow so an example scans at a glance.
    return line
      .replace(/^(\s*)fox\b/, (_, sp: string) => `${sp}\x1b[1;36mfox\x1b[0m`)
      .replace(/"[^"]*"/g, (m) => `\x1b[33m${m}\x1b[0m`);
  };
  return {
    b: p("1"),
    dim: p("2"),
    cyan: p("36"),
    yellow: p("33"),
    green: p("32"),
    red: p("31"),
    gray: p("90"),
    heading: p("1;36"),
    action: p("1;36"),
    flag: p("1"),
    placeholder: p("33"),
    example,
  };
}

/**
 * Next-step hint lines for errors a CLI user actually hits.
 *
 * Kept separate from the message so every caller (argv parser, app startup,
 * turn failures, plugin commands) gets the same trailing hints, and so the
 * error's first line stays a single fact.
 */
export function hintsFor(message: string): string[] {
  const hints: string[] = [];
  // Only the FIRST line is the error's claim. Later lines are context (a list
  // of known flags contains `--request-timeout-ms`, and matching that as a
  // timeout error would attach a nonsensical hint to an unknown-flag report).
  const head = message.split("\n")[0] ?? "";
  // match triggers on the head only, but dedupe against the WHOLE message: a
  // caller that already put the next step in its own text must not get it twice
  const add = (hint: string) => {
    if (!message.includes(hint) && !hints.includes(hint)) hints.push(hint);
  };
  if (/no API key configured/i.test(head) && !/\/login/i.test(head)) {
    add("run /login inside a session, or export FOX_AGENT_API_KEY");
  }
  if (
    /invalid api key|incorrect api key|unauthorized|\b401\b|authentication/i.test(
      head,
    ) &&
    !/\/login/i.test(head)
  ) {
    add("check the API key and profile with /login");
  }
  if (/unknown provider/i.test(head) && !/\/login/i.test(head)) {
    add(
      "pass --provider <name> with one of the names it lists, or fix 'provider' in config.toml",
    );
  }
  if (
    /no model configured|unknown model|model[^\n]*(?:not found|does not exist)/i.test(
      head,
    )
  ) {
    add("pick a model with --model <id>, or /model inside a session");
  }
  if (/config file not found/i.test(head)) {
    add("check the path passed to --config; omit it to use the global config");
  }
  if (/needs a value/i.test(head))
    add("run 'fox --help' for flag names and examples");
  if (
    /expects a (?:fraction|non-negative|whole)/i.test(head) &&
    !/for example/i.test(message)
  ) {
    add("run 'fox --help' for each flag's accepted range");
  }
  if (
    /a turn is already (?:running|started)|prompt is already running/i.test(
      head,
    )
  ) {
    add("wait for it to finish, or fork the session with /fork");
  }
  if (/owner daemon|owner speaks protocol|no owner|owner refused/i.test(head)) {
    // the protocol-mismatch error already tells the reader to restart both;
    // adding the in-process escape hatch is the one new thing left to say
    add(
      /restart both/i.test(message)
        ? "or set FOX_AGENT_OWNER_DAEMON=0 to keep turns in-process"
        : "restart other fox windows and the owner daemon, or set FOX_AGENT_OWNER_DAEMON=0",
    );
  }
  if (
    /ECONNREFUSED|ENOTFOUND|fetch failed|Unable to connect|socket hang up/i.test(
      head,
    )
  ) {
    add("check baseUrl / FOX_AGENT_BASE_URL and your network");
  }
  if (/timed? ?out|timeout/i.test(head)) {
    add("raise --request-timeout-ms, or switch to a faster model");
  }
  // the "no session" message from app.ts already points at `fox ls`; only add
  // the pointer when the message does not carry it
  if (/no session '/i.test(head) && !/fox ls/i.test(message)) {
    add("list sessions with 'fox ls', then resume by index or id");
  }
  return hints;
}

/** The message plus its next-step hint lines (two-space indent). */
export function withHints(message: string): string {
  const bare = message.replace(/^\n+/, "");
  const hints = hintsFor(bare);
  return hints.length ? [bare, ...hints.map((h) => `  ${h}`)].join("\n") : bare;
}

/**
 * Format one error as a block: bold red `fox-agent:` prefix when colored,
 * then the message and dimmed hint lines (everything after the first line).
 * Piped output stays byte-plain.
 */
export function formatErr(message: string, color = stderrColor()): string {
  const stripped = message.startsWith("fox-agent:")
    ? message.slice("fox-agent:".length).trimStart()
    : message;
  const bare = withHints(stripped);
  if (!color) return `fox-agent: ${bare}`;
  const [first, ...rest] = bare.split("\n");
  const lines = [
    `\x1b[1;31mfox-agent:\x1b[0m ${first}`,
    ...rest.map((l) => (l.trim() ? `\x1b[2m${l}\x1b[0m` : l)),
  ];
  return lines.join("\n");
}

export function printErr(message: string): void {
  // process.stderr.write rather than console.error: Bun wraps console.error in
  // its own red/reset escapes on a TTY (`\x1b[0m\x1b[31m`), which doubles up on
  // the bold-red prefix formatErr already emits
  process.stderr.write(formatErr(message) + "\n");
}
