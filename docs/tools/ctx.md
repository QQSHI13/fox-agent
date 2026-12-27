---
tags:
  - tools
  - context
---

# `ctx`: the agent's own context window

This is the tool the project is named for. Every message in the transcript
carries a stable `[N]` node marker, and `ctx` lets the model search, hide and
rewrite what it sees.

**`ctx` is a view operation.** Storage is append-only and never touched. Hiding a
node writes a view op; `restore` writes another; `/undo` walks the last one back.
Nothing is ever lost, which is why the agent can prune aggressively without
fear.

## Operations

| Op                | Arguments                          | Effect                                                                                                                                                              |
| ----------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `search`          | `pattern` (regex), `role`, `limit` | Find nodes by pattern; returns **snippets**, not whole bodies. When `limit` cuts the listing, the result says how many were withheld                                |
| `delete`          | `ids`, `summary`                   | Hide nodes from the view; a `summary` leaves a one-line note in their place                                                                                         |
| `delete_by_query` | `pattern`, `role`, `all`           | Hide every node matching a pattern. Matches **all** visible nodes (never a truncated first-N), and requires `all: true` when the pattern matches everything visible |
| `replace`         | `id`, `content`                    | Rewrite one node's text                                                                                                                                             |
| `restore`         | `ids`                              | Un-hide nodes                                                                                                                                                       |

Multiple ops batch into one call:

```jsonc
{
  "ops": [
    { "op": "search", "pattern": "error", "role": "tool" },
    { "op": "delete", "ids": [12, 19], "summary": "ran build; fixed 2 errors" },
  ],
  "reason": "the output I need is below",
}
```

## Why search, not read

`search` exists because the natural failure mode of a context-editing tool is
reading the whole window to decide what to cut — which is the cost it was meant
to remove. Search returns snippets; the model queries rather than re-reads.

A model with the marker column in front of it already sees which nodes are
large; a separate `stats` op that re-listed sizes bought nothing a decent model
couldn't see, so it was removed.

## Auto-compaction (reversible, and still the agent's)

The harness never summarizes behind the agent's back, but it does ship a
**bundled plugin** that can — and every fold it makes is just more `ctx`
ops, so nothing is destroyed and `/undo` walks it back.

- Past `compactWarnAt` (default 0.8) the runtime header tells the agent how full
the window is and to compact deliberately, and the `compaction` plugin's
`beforeContext` hook folds the oldest whole turns into one LLM-written summary
node (`replace` + `delete` ops, kept `compactKeepTurns` turns verbatim, default
10).
- Past `compactCtxOnlyAt` (default 0.9) every tool except `ctx` is disabled,
because the one useful action left is shrinking the window; the plugin folds
harder there (keeping only the last couple of turns) and truncates any single
oversized tool result.
- `compaction = false` keeps the plugin loaded but inert; `disabledPlugins =
["compaction"]` removes it (and its `/compact` command) entirely.

`/compact [keepTurns]` runs the same fold on demand. The agent can still do
context surgery with `ctx` directly at any point — the plugin is a rail, not a
gatekeeper.

## Paired invariants

`ctx` edits obey the same pairing rule as everything else: an assistant
`tool_call` and its `tool_result` travel together. Rendering repairs pairs on
projection, so hiding one member of a pair cannot produce an orphaned
`tool_result` — the condition a provider hard-400s on.

Markers are the anchor. Hiding, reordering or compacting never renumbers them;
only `/prune compact` renumbers `[N]` 1..n, and it says so.

## Related

- `/ops` — show the context surgery performed so far.
- `/undo` — revert the last op.
- `/view` — preview visible nodes with role and preview text.
- `/prune` — reclaim the disk that hidden context still occupies.
- `contextMarkers = false` hides `[N]` in the transcript (display only — the
  markers the agent uses are unaffected).
