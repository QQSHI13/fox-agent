# Tools — the exact contract

Two facts shape the whole set: **nothing is withheld** (`exec` runs anything with
the user's privileges, so no other tool is a sandbox boundary), and **most tools
are bundled plugins**, so each can be shadowed or switched off with
`disabledPlugins`.

## Roster

Core (`src/tools/index.ts` → `baseRegistry`): `read`, `write`, `edit`, `glob`,
`grep`, `exec`, `ctx`.

Bundled plugins (`src/plugins/bundled.ts` + `src/plugins/bundled/*.ts`): `pty`,
`todo`, `fetch`, `repl`, `task`, `question`, `lsp`, `mcp` (bridge), `cost` (no
tool — one `/cost` command + status segment), `compaction` (no tool — a
`beforeContext` hook that auto-folds old turns, plus `/compact`), `restart` (no
tool — `/restart`), the four provider formats (`bundled:openai-compatible` …),
and `bundled:providers`. `gateway` is NOT a plugin: it is built into the owner
daemon (`fox gateway`).

Plugin names to disable: `pty`, `todo`, `fetch`, `repl`, `task`, `question`, `lsp`,
`mcp`, `cost`, `compaction`, `restart`, and the provider formats
`openai-compatible`, `openai-responses`, `anthropic`, `google`. Short or
`bundled:`-prefixed both work.

## Paths and cwd

Every tool taking a path accepts a **relative** one, resolved against the
session's cwd. `exec`'s `workdir` is per-call and never sticky; `pty`'s shell
starts in the session directory and then keeps whatever directory it is given.
Both behaviours are deliberate — see the human docs' `tools/exec-pty.md` if you
are changing them.

## Per-tool notes worth knowing before you edit one

- **`read`** — line-numbered output is load-bearing: `edit`'s exact-match anchors
  depend on it. `readCap` (default 50000) is a **soft** budget applied only when
  the call passes no `limit` (`min(readCap, toolOutputCap)`, and the note says
  `soft budget`); an explicit `limit` is honoured exactly, `full: true` bypasses
  everything, and the hard ceiling is the 10 MB size check. Media attaches only
  if the model accepts that kind (`modelAcceptsMedia`).
- **`edit`** — whitespace-tolerant fallback match; `edits[]` applies in order.
  Requires a **unique** match unless `replaceAll`; failure must name the anchor.
- **`write`** and **`edit`** both report post-edit diagnostics in the result.
  Diagnostics degrade to silence, never to a failed edit.
- **`exec`** — kills the **process group** (TERM then KILL at 1.5s). `full: true`
  lifts the per-call output cap. `timeout_ms` default 120000.
- **`ctx`** — view only; storage never written. `delete_by_query` requires
  `all: true` when the pattern matches everything visible. Ops batch in one call.
- **`pty`** — tmux-backed; `keys` is literal (`^c` = ctrl+c, `"\n"` = enter). It
  must report a vanished tmux session and a `$HOME` fallback explicitly rather
  than pretending the shell is intact. Released via `onSessionEnd`.
- **`repl`** — in-process `vm`; real host globals. `tools.call(name, args)` bypasses
  the turn loop's `beforeTool`/`afterTool` hooks. Nesting capped at 3.
  `timeout_ms` is the caller's to set — no upper bound, `0` = never time out.
- **`task`** — foreground only; protocol follows the `[agents.*]` entry's shape
  (`command` → ACP). Delegation depth capped at 3 via
  `FOX_AGENT_DELEGATION_DEPTH`. `default` cannot be rebound.
- **`question`** — fails fast when `ctx.ui` is absent (headless), telling the model
  to decide itself. Never blocks on an answer that cannot come.
- **`fetch`** — refuses loopback/private/link-local/metadata, re-checks **every**
  redirect hop, caps bodies mid-stream. `FOX_AGENT_ALLOW_PRIVATE_FETCH=1` overrides.
- **`compaction`** — `beforeContext` hook: past `compactWarnAt` (warn) or
  `compactCtxOnlyAt` (ctxOnly) it folds the oldest whole turns into one LLM
  summary node via a reversible `replace` + `delete` ops pair; the raw log is
  untouched so `/undo` restores it. `compaction = false` keeps the plugin loaded
  but inert; `compactKeepTurns` (default 10) is how many recent turns stay
  verbatim in the warn stage (the hard ctxOnly stage keeps 2).

## Adding a tool

A tool is `{ def: ToolDef, run(args, ctx) → ToolResult | string }`. Prefer a
**bundled plugin** over a `baseRegistry` entry: it gets shadowing, `disabledPlugins`
and the `onSessionEnd` lifecycle for free, and `buildSystemPrompt` derives the
roster from the live registry so no prompt edit is needed. A tool that needs state
per session keys it on `ctx.sessionId` and releases it in `onSessionEnd`.

A plugin's `tools` may be an **array** or a **function of the registry** as it
stands at merge time. The function form is what makes _wrapping_ possible — it is
the only moment the tool you are about to shadow is still reachable:

```ts
tools: (current: ReadonlyMap<string, Tool>) => {
  const inner = current.get("exec");
  if (!inner) return [];
  return [
    { def: inner.def, run: async (a, c) => veto(a, c) ?? inner.run(a, c) },
  ];
};
```

Reuse `inner.def` — a new description or schema for a shadowed tool changes what
the model sees and invalidates the cached system prompt. The map is a copy; read
it, do not mutate it. `pluginTools` in `src/tools/index.ts` is the single place
this union is unwrapped, so every caller agrees on the rule.

Return `ok(output)` / `fail("error: …")` from `src/tools/types.ts`. Errors are
`fail`, not throws — a throw is caught but loses the message the model needs.
