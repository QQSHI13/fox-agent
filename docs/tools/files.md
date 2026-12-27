---
tags:
  - tools
---

# File tools: read, write, edit, glob, grep

## `read`

Returns line-numbered text (`n: line`), which is what makes `edit`'s exact-match
anchors reliable.

- `offset` / `limit` page through a large file. An explicit `limit` is honoured
  **exactly** — even above the configured caps — so a caller-sized window is
  never re-capped. A listing cut short says so and names the `offset` to continue
  from, rather than reading as the complete file.
- With no `limit`, `readCap` (default 50 000 chars) is a **soft** budget: the
  output stops before exceeding `min(readCap, toolOutputCap)` and the note reads
  `… truncated at line N of M total — soft budget; re-read with full:true or a
  smaller limit`.
- `full: true` reads the whole file regardless of every cap and guard.
- The hard ceiling is a size check: a file over 10 MB is refused with a pointer
  to `exec` for slicing, not truncated silently.
- Images, audio and video are attached as **media** when the active model accepts
  that kind — Gemini takes all three, the GPT and Claude families take images.
  Otherwise the tool says so plainly.
- Other binary files are refused (a NUL-byte sniff), not dumped into the
  transcript.

### Attachments

An attached image rides to the provider as base64, which is 4/3 of the file's
size, inside a JSON request body. A long session that accumulates screenshots
can therefore overrun the endpoint's body cap (typically 64 MiB) and every
later turn fails with `HTTP 413` — even though the _token_ budget still reads
comfortable, because media is billed at a flat estimate rather than by size.

So the request copy is re-encoded before it is sent:

- **PNG → WebP lossless.** Pixel-exact, and measured 0.60x on real screenshots.
  It is deliberately _not_ resized: Lanczos resampling invents colours and an
  exact-matching codec then pays for them, so resizing can make a lossless file
  bigger. Vision models downscale past 1568 px on their own side anyway.
- **JPEG → WebP q90**, long edge capped at 1568 px. A JPEG cannot go lossless:
  the source is already lossy, so a lossless re-encode preserves the artifacts
  and roughly triples the size.
- Everything else passes through: WebP is already WebP, GIF may be animated,
  and audio/video/PDF have no lossless equivalent (compressed audio has no
  redundancy left, and FLAC/FFV1 are larger and not accepted as model input).

The **stored blob is never touched** — full resolution, original codec — so
`/undo`, `ctx restore`, share pages and the TUI keep the original. Only the
request copy is re-encoded, and it is cached per blob so a long session
rebuilds it once, not once per step. Set `mediaWebp = false` (or
`FOX_AGENT_MEDIA_WEBP=0`) when an endpoint rejects `image/webp`.

## `write`

Creates parent directories and writes the file. Two things follow from "the edit
already reports what it broke": `write` reports **type errors** in the result
too, on the same path as `edit`.

## `edit`

The patch engine is whitespace-tolerant: an `oldString` that does not match
exactly is matched with whitespace-insensitivity and the replacement preserves
the file's relative indentation. That exists because models reproduce
indentation badly, and a failed edit costs a whole extra step.

Two forms:

```jsonc
{ "path": "src/a.ts", "oldString": "...", "newString": "..." }
{ "path": "src/a.ts", "edits": [ {"oldString": "...", "newString": "..."}, ... ] }
```

`edits` applies in order, in one call — use it for several changes to one file
rather than three round trips. `replaceAll: true` replaces every occurrence.

### Post-edit diagnostics

`edit` and `write` report what the change broke, in the tool result, without the
model asking:

```
edited src/loop/turn.ts (1 replacement)
diagnostics (typescript, 1 error):
  src/loop/turn.ts:214:9 error 2322  Type 'number' is not assignable to type 'string'.
```

Language servers are found on `PATH` and started on demand, one per project root,
then kept warm. Measured on this repo, a cold `typescript-language-server` takes
~4s to first answer and ~1s per edit after that, against 11.5s for a whole
`tsc --noEmit`. Built in: `typescript-language-server` (ts/tsx/js/jsx/mjs/cjs),
`pyright-langserver` (py/pyi), `rust-analyzer` (rs). Add others with `[lsp.*]`.

Only **errors and warnings** are reported, capped at 12 per edit. Hints are
dropped on purpose: "declared but never read" fires legitimately whenever a
helper is written in one edit and called in the next, and reporting it trains the
model to chase noise. Multi-line messages (TS overload dumps, rustc
explanations) collapse to their first line.

Everything here degrades to **silence** rather than to a failed edit — no server
installed, a server that won't start, one that hangs, a project too big to
analyze in time: the edit still succeeded, and is reported as such. When no
language server applies, fox-agent falls back to its own bracket-balance check.
Turn it off with `diagnostics = false` or `FOX_AGENT_DIAGNOSTICS=0`.

Two traps, both of which fail _silently_:

- `typescript-language-server` refuses to start unless `typescript` resolves from
  the project root (`npm i -D typescript`).
- A file outside `tsconfig.json`'s `include` gets zero diagnostics, with no
  complaint.

## `glob`

Find files by wildcard pattern (`src/**/*.ts`). Use `limit` to cap results; the
default 500 is a guard against a pattern that matches a whole tree.

## `grep`

Regex search over file contents, returning `path:line: match`. Uses ripgrep when
it is on `PATH` and falls back to a built-in walker when it is not. `include`
filters by glob, `path` scopes the search.

Prefer `grep` over `exec` with `grep`/`find`: it returns structured matches, has
no quoting hazards, and cannot accidentally run something.
