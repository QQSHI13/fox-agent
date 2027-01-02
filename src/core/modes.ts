/**
 * What a session is allowed to do: `work` is the full harness, `chat` is
 * conversation that may read but never change the machine.
 *
 * One notion of "read-only" shared by every surface: the gateway's chat mode
 * and ACP's read-only session mode withhold the same tools.
 */
export type ChatMode = "work" | "chat";

export const CHAT_MODES: readonly ChatMode[] = ["work", "chat"];

export function isChatMode(v: unknown): v is ChatMode {
  return v === "work" || v === "chat";
}

/** Coerce a stored/unknown value: anything that is not `chat` is `work`. */
export function chatModeOf(v: unknown): ChatMode {
  return v === "chat" ? "chat" : "work";
}

/**
 * Tools that mutate the machine, withheld whenever a session must not have
 * side effects (ACP `read-only`, gateway `chat` mode).
 *
 * `write`/`edit`/`exec`/`pty` are the obvious ones. `repl` and `task` are here
 * for the same reason and were the leak: a vm context seeded with the real
 * `process` can spawn a child or `import("node:fs")`, and `task` starts another
 * agent with the full registry — either is a one-line way around the mode.
 * `ctx` stays: it edits the window, not the disk.
 */
export const MUTATING_TOOLS = ["write", "edit", "exec", "pty", "repl", "task"];

/** Tool names to withhold for a mode, or undefined for the full set. */
export function excludeToolsFor(mode: ChatMode | string | undefined): string[] | undefined {
  return chatModeOf(mode) === "chat" ? MUTATING_TOOLS : undefined;
}
