---
tags:
  - tools
---

# Tools

The model reaches the machine through tools. Two facts shape the whole set:

- **Nothing is withheld.** `exec` runs anything with your privileges, so every
  other tool is a convenience for doing the same thing _precisely_, not a sandbox
  boundary. Read the [security model](../architecture/security.md).
- **Most of them are plugins.** `pty`, `todo`, `fetch`, `repl`, `task`, `lsp`,
  `question` and `mcp` ship as bundled plugins through the same merge path a
  third-party module gets. That means each can be shadowed by name or switched
  off with `disabledPlugins`, and none of them has a private path into the loop.

## The core set

These are the harness itself (`src/tools/index.ts` → `baseRegistry`):

| Tool                  | One line                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------------- |
| [`read`](files.md)    | File contents, line-numbered; images/audio/video attach as media when the model accepts them |
| [`write`](files.md)   | Create or overwrite a file                                                                   |
| [`edit`](files.md)    | Patch a file through a whitespace-tolerant engine; reports what the change broke             |
| [`glob`](files.md)    | Find files by wildcard pattern                                                               |
| [`grep`](files.md)    | Search contents with ripgrep when present                                                    |
| [`exec`](exec-pty.md) | Run a shell command; never drifts from the session directory                                 |
| [`ctx`](ctx.md)       | Search, hide and rewrite the model's own context window                                      |

## Bundled plugin tools

| Tool                      | Plugin             | One line                                                                       |
| ------------------------- | ------------------ | ------------------------------------------------------------------------------ |
| [`pty`](exec-pty.md)      | `bundled:pty`      | A persistent tmux-backed shell that keeps its cwd and env                      |
| [`fetch`](fetch-repl.md)  | `bundled:fetch`    | HTTP(S) → readable text, with the local network refused                        |
| [`repl`](fetch-repl.md)   | `bundled:repl`     | In-process JavaScript scratchpad with persistent variables and background jobs |
| [`todo`](index.md#todo)   | `bundled:todo`     | The session's task list, shown in the runtime header                           |
| [`task`](task.md)         | `bundled:task`     | Delegate a subtask to another agent over ACP                                   |
| [`lsp`](lsp.md)           | `bundled:lsp`      | Definition / references / hover / symbols from a real language server          |
| [`question`](question.md) | `bundled:question` | Ask the user a structured question mid-run and wait                            |
| [`mcp`](mcp.md)           | `bundled:mcp`      | Tools from every configured MCP server                                         |

Three bundled plugins contribute no tool. `cost` adds a `/cost` command plus a
status segment; `compaction` adds a `beforeContext` hook (auto-fold older turns
into a reversible summary, see [ctx](ctx.md#auto-compaction-reversible-and-still-the-agents))
and `/compact`; `restart` adds `/restart`. The web gateway is built into the owner
daemon (`fox gateway` is a built-in command that starts its listener).

Every name above — plus `compaction`, `restart` and the four provider formats
(`openai-compatible`, `openai-responses`, `anthropic`, `google`) — is what
`disabledPlugins` takes, with or without the `bundled:` prefix.

## Path resolution

Every tool that takes a path accepts a **relative** one and resolves it against
the session's cwd. Absolute paths are for paths genuinely outside the project.
`exec`'s `workdir` and `pty`'s starting directory follow the same rule — but only
`pty` keeps drifting after that. See [exec vs pty](exec-pty.md).

## Slow calls

A step runs its tool calls in parallel and waits for all of them to finish, so
one slow call — a 30-second build, a `read` of something on a cold network
mount — holds the step until it completes. The model sees every result together
once the slowest call is done; nothing is detached or backgrounded.

The _wait_ is unbounded, but the tool is not: a tool that honours `ctx.signal`
still stops properly on interrupt (esc).

## Caps

Two config keys bound tool output, because a runaway command can otherwise
consume the context window in one step:

- `toolOutputCap` (default 30 000 chars) — per-result cap across tools.
- `readCap` (default 50 000 chars) — the soft budget for a `read` with no
  explicit `limit`; the note says how far it got and how to continue. An explicit
  `limit` is honoured exactly, and `full: true` bypasses every budget.

A third key bounds what you and the model _read_ without touching what a tool
may produce:

- `toolPresentationCap` (default 60 000 chars, `0` = never) — when a stored
  result exceeds it, the harness appends a `replace` view op holding a head+tail
  excerpt. The row in `messages` keeps every byte, so `/undo` or
  `ctx restore` brings the whole thing back, and the transcript's expand key
  re-reads it from SQLite. `ctx` and `todo` are never truncated. Each such op
  records a policy `version`, so a replay can tell a harness excerpt apart from
  a `ctx`-authored edit.

`exec` additionally takes `full: true` to lift the per-result cap for one call.

## `todo`

`todo` replaces the whole list each call. The current list rides the **runtime
header** of every step, at the message tail rather than in the system prompt —
that placement is deliberate: a live value in the cached system-prompt prefix
would re-bill the whole prompt on every step.

Statuses are `pending` / `in_progress` / `done`; the plain rendering uses
`[ ]` / `[~]` / `[x]` so it survives terminals without emoji support.
