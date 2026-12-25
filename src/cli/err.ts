/**
 * CLI error formatting — kept free of heavy imports so the entry (cli.ts) can
 * use it for ConfigError without evaluating app.ts or commands.ts.
 * Piped stderr (and NO_COLOR) stays byte-plain; a TTY gets a bold red prefix
 * and dim hint lines (everything after the first newline).
 */
export function stderrColor(): boolean {
  return !!process.stderr.isTTY && !process.env.NO_COLOR;
}

export function formatErr(message: string, color = stderrColor()): string {
  const bare = message.startsWith("fox-agent:") ? message.slice("fox-agent:".length).trimStart() : message;
  if (!color) return `fox-agent: ${bare}`;
  const [first, ...rest] = bare.split("\n");
  const lines = [`\x1b[1;31mfox-agent:\x1b[0m ${first}`, ...rest.map((l) => `\x1b[2m${l}\x1b[0m`)];
  return lines.join("\n");
}

export function printErr(message: string): void {
  console.error(formatErr(message));
}
