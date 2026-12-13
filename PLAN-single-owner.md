# Plan: one owner per session (multi-frontend, multi-device)

Status: **proposal, not started.** Written 2026-12-13 on branch `design/single-owner`.

## The question this answers

fox-agent is becoming a general-purpose agent: TUI today, but browser, services and
other devices next. Which MCP/session architecture survives that?

## Why the current shape does not

Four assumptions are local-only. Every one of them breaks the moment a second
machine is involved:

| assumption | where | survives a second device? |
|---|---|---|
| turn lock = PID liveness | `src/store/lock.ts` → `process.kill(pid,0)` (`src/core/proc.ts:15`) | **no** |
| MCP pool = unix socket | `src/mcp/pool.ts:68` — `agentHome()/mcp-pool.sock` | **no** |
| session = a local sqlite file | `src/core/paths.ts:30` — `sessionDbPath()` | **no** |
| the turn runs inside the frontend | `runTurnCore` called from `tui/app.ts`, `app.ts`, `acp/server.ts` | **no** |

The lock is the load-bearing one. Two frontends on one session today arbitrate by
writing a PID to a file and checking whether that PID is alive. Across devices PIDs
are meaningless, so keeping that guarantee would mean building distributed locking
to protect a local-file invariant.

## The three candidate models

### A. Version-keyed MCP pools (rejected)

Each build gets its own socket (`mcp-pool-<build>.sock`); old clients keep the old
daemon, which exits when its last client leaves.

- Keeps working during a rebuild, no availability gap.
- **But**: two daemons alive during a transition, each owning its own children.
  Measured cost of that duplication: `chrome-devtools-mcp` is 58.1 MiB, and a second
  instance on the **same Chrome profile** is **+327 MiB / 6 processes** (superlinear).
  This config runs `chrome-devtools` and `thorium-devtools`, so the overlap window
  doubles a real singleton.
- Solves nothing about multi-device: it is still a socket in `agentHome()`.

### B. Drain-first + reload marker (adopted as Phase 0)

One socket. The daemon reloads by draining and re-exec'ing in place; clients wait on
a marker instead of falling back.

- No duplication, no version-key complexity, closes the stale-daemon bug.
- **But** it is still single-machine, and a reload still costs one full re-handshake,
  because exec closes the children's stdio (verified: a child holding our pipe sees
  EOF and exits on `execve`).
- Worth doing anyway: it fixes a bug that is live today.

### C. Single owner (the target)

One process owns: the turn loop, the session appends, the turn "lock", and the MCP
children. Frontends are clients over a transport.

`events.ts` already is the wire format — see `src/core/events.ts` (53 lines) and the
four frontends that map from it (`tui/app.ts`, `acp/updates.ts`, `app.ts`,
`gateway/host.ts`). The `FoxHostApi` shape in `gateway/host.ts` already declares what
an owner must expose:

```ts
turn(sessionId, prompt, signal): AsyncGenerator<AgentEvent>
sessions: { list, messages, create, usage }
commands: { run }
```

**What it collapses:** with one owner, the MCP pool daemon and the gateway are the
same process. The stale-daemon bug, the duplicate-Chrome risk, the "no MCP during
reload" window and the version-key complexity all disappear, because the daemon/client
split that produces them stops existing.

## The constraint that decides the boundary

`VirtualTranscriptDeps.row(seq)` is called **synchronously** inside the frame derive
(`src/tui/transcript.ts:248`, inside `computeFrame`, inside `screen.pushFrame` at
`src/tui/app.ts:4548`). An IPC round-trip **cannot** be awaited there.

So the split cannot be "client renders, owner serves rows". It must be:

| stays in the client | moves behind the boundary |
|---|---|
| `VirtualTranscript`, `computeFrame`, wrap/markdown/highlight | turn execution (7 `runTurnCore` call sites) |
| `lineCache`, row memo, plane painting | the turn lock (`lock.ts`) |
| session *reading* (local, read-only replica) | appends (owner is the only writer) |
| input, keys, pickers, picker UI | MCP children (folds into the owner) |

The client keeps a **local read replica** and is notified when rows land. This
preserves synchronous rendering, and it is also what makes a browser client possible
later: it has its own row cache fed by the same event stream.

## Phases

### Phase 0 — drain-first + reload marker (local, ~1 file)

Ships the fix for the live stale-daemon bug. `{method:"reload"}` → drain in-flight
calls → write marker → `execve`. Client waits on the marker instead of falling back
to `mcpTools` (`src/tools/index.ts:176` — which today forks its own children on a
miss, ~58 MiB and a 30–45 s handshake each).

Marker: `<agentHome>/mcp-pool.reload` = `{phase: "starting"|"ready"|"failed", pid, build}`.
Client: on connect failure or a live `starting` marker → wait bounded (~45 s, matching
the handshake), retry. Only `failed`/absent falls back.

**Done when:** after a reload no client forks its own children, and the window is
bounded by the marker rather than by the handshake.

Precondition already shipped: `d730110` (never displace a live daemon), which is what
makes "exactly one daemon owns the socket" true.

### Phase 1 — split the turn from its rendering, still in-process

**The finding that reshapes this phase.** The current architecture is already *partly*
inverted, and that inversion is the actual obstacle:

```ts
// src/loop/steer.ts:431 — core DELEGATES the turn to the client when it can
const stream =
  host.turn?.(text, ctl, continuationParentId ? { continuationParentId } : undefined) ??
  runTurnCore(sessionId, host.provider(), text, ctl.signal, { … });
```

`SessionHost` (`steer.ts:166`) lets a frontend supply the turn stream. The TUI does
(`attachTuiHost`, `app.ts:2087` → `turnStream`, `app.ts:1703-2057`). So for typed and
steered turns, **the client drives the loop and renders in the same function** — 354
lines mixing ownership with painting:

| inside `turnStream` | count | belongs where |
|---|---|---|
| `push(` (transcript items) | 25 | client |
| `reconcileNode` (anchor live→stored) | 9 | client |
| `touch(` / `bumpItems` | 7 | client |
| `createSession` | 1 | **owner** |
| `pinSession` | 1 | **owner** |
| `attachTuiHost` | 1 | **owner** |

Good news: **storage is already in core.** `runTurnCore` appends the rows itself
(`turn.ts:660, 718, 770, 782`), so the owner already owns writes. And `acp/server.ts:365`
calls `runTurnCore` **directly** — ACP never inverts. So the TUI is the one frontend
holding a privileged position, and the fix is to remove that privilege rather than to
invent a boundary.

**Phase 1 is therefore: stop the inversion, not add a layer.**

1. Delete the `host.turn?.()` escape hatch in `steer.ts:431` — core always runs the turn.
   The TUI keeps its rendering by *consuming* the event stream it already consumes
   (`for await (const ev of runTurnCore(...))`), exactly as `app.ts:503` and
   `acp/server.ts:365` do today.
2. Move the three ownership calls out of `turnStream` into the owner's turn entry:
   session creation (`createSession`), pinning (`pinSession`), host attach
   (`attachTuiHost`).
3. Split `turnStream` into `renderEvent(ev)` (the 13 `ev.type` branches) driven by a
   loop the owner supplies. This is a mechanical extraction and it is the whole of the
   client's turn-side work.

That also retires six module-level `Map`s in `steer.ts` (`pending`, `wakes`, `hosts`,
`running`, `controllers`, `background`) from "global per-process state" to "state a
single owner holds per session" — which is the thing that makes the turn lock deletable
in Phase 2 rather than patched.

`src/tui/app.ts` also makes **26** direct store calls today: `getMessage` ×5,
`projectDisplay` ×4, `getSession` ×3, `forkSession` ×3, `applyViewOps` ×3,
`kvGet` ×2, `createSession` ×2, `allMessagesLite` ×2, `listSessions` ×1,
`appendOps` ×1. Reads stay (local replica); writes move.

**Done when:** `steer.ts` has no `host.turn`, ACP and TUI drive turns through the same
path, the full suite passes, and a real resume → turn → `/undo` → `/restart` cycle
behaves identically. Done badly this is the same class of bug as `d4e1efc` (a
stale/wrong frame), which took a session to find.

### Phase 2 — make the owner a process

Owner becomes a daemon, reusing the pool's spawn path (`selfCommand()` already handles
compiled-vs-source). Transport: unix socket, NDJSON, same `Link` shape as
`src/mcp/pool.ts`. Clients subscribe to row notifications; reads stay local.

**The lock is deleted, not patched** — one owner per session turns a PID file into an
in-process map. That is the step that makes cross-device correct instead of requiring
distributed locking. Phase 1 is what makes it possible: once `steer.ts` holds no
per-process turn state and the TUI no longer drives turns, the six module-level `Map`s
become owner fields and `lock.ts` has nothing left to arbitrate.

Because Phase 1 leaves the TUI consuming the same `AsyncGenerator<AgentEvent>` that ACP
already consumes, Phase 2 is **transport substitution, not a rewrite**: replace the
in-process `runTurnCore(...)` call with a socket call that yields the same events.

**Done when:** two TUIs on one session both render live, neither can interleave
writes, `lock.ts` is gone, and ACP still passes `bun scripts/acp-accept.ts`.

### Phase 3 — transport swap

Only now is a browser/service client possible. `Bun.serve` + WebSocket.

**Auth is a prerequisite, not a follow-up.** `gateway/host.ts` has none today; a unix
socket's filesystem permissions were doing that job implicitly. A WS listener has no
such protection.

#### Decision (2026-12-13): the web surface is a SEPARATE PROCESS, same binary

Entry point `fox serve --web` in this codebase, not an HTTP listener bolted onto the
owner. The reason is privilege, not modularity:

The owner holds the provider API keys, every session's full history, and `exec` with
full machine access. Today a unix socket authenticates that with **filesystem
permissions**. Putting a TCP/WS port on that same process means the maximum-privilege
process has a network listener, and only newly-built auth stands between a stranger and
`exec`. A separate process can run as another user, in a container, with nothing but a
socket to the owner; and an HTTP-parsing bug cannot kill the process holding live turns.

Cost is near zero **after Phase 2**, because the owner's client protocol already IS the
boundary — the web layer is another client yielding `AgentEvent`, exactly like ACP.

#### Open decision: what the wire carries (rows vs semantic content)

Do NOT design around "the browser shares the render kernel." `events.ts` is 53 lines
with zero imports and `layout.ts` imports only `import type { Seg }`, so the kernel is
nearly portable — but two things argue against reusing it for the web:

1. `liveTheme` is module-level mutable state (`themes.ts:375` — `let current: Theme`), so
   two clients sharing one process would fight over the theme.
2. A DOM renderer gets native selection, real scrolling and proper fonts; a cell grid
   reproduces the TUI's text fidelity. Sharing `wrapSegs` would give pixel-identical
   output and throw away what makes a browser worth using.

The TUI must receive rows (its `deps.row()` is synchronous). A browser most likely wants
semantic content (markdown + metadata) and wraps in CSS. Settle this before Phase 3
design; it determines whether the browser client shares the kernel or bypasses it.

**macOS caveat (researched):** Bun 1.4.0 has a unix-socket server bug on macOS arm64
(`Bun.serve({unix})` accepts connections but never responds). Phase 2's transport is
`node:net` (what `pool.ts` already uses), which is not affected — but the WS listener
in Phase 3 should be verified on macOS before it is relied on.

## What this plan deliberately does not do

- **Version-keyed pools** — Phase 2 dissolves the split that creates the version
  problem.
- **A thin-client renderer** — measured: a paint-only front-end is 23.8 MiB vs 5.1 MiB
  of TUI code. Bigger, not smaller. Layout must stay client-side regardless
  (width-dependent; a full re-wrap was 71.8 ms/frame).

## Unknowns that need measuring before committing

1. **Row-notification cost.** If the owner must push deltas at frame rate, that is a
   new IPC budget nobody has sized. The existing pool IPC measured 164k rows/s /
   19 MiB/s, which is ~1000x headroom over a model stream — but that was NDJSON
   request/response, not per-frame push.
2. **`media` on the wire.** `render.ts` parses `media` at the provider boundary; the
   transcript ignores it. A replica must not drag the 58 MB of blobs in a real session
   through the socket. Needs an explicit column policy.
3. **Phase 1 is still a large diff** — it deletes an escape hatch three frontends have
   grown to depend on, and `turnStream` is 354 lines to dismantle. But it is now
   *bounded*: one function split, one delegation removed, three ownership calls moved.
   It needs its own session and a written test list before the first edit.
4. **Memory is a separate, already-measured problem** that Phase 2 should not be asked
   to solve. On a 3,629-message session: `allMessages` (`SELECT *`) costs +150 MiB,
   `projectView` +158 MiB, and the TUI forces `projectView` resident through the status
   bar (`app.ts:3999` → `sessionContextTokens` → `estimateViewTokens` → `projectView`),
   with `MAX_VIEWS = 8` pinning up to eight sessions' bodies. A live instance's 479 MiB
   split as: 322 anon, 111 mmapped session db (`PRAGMA mmap_size` = 256 MB,
   `db.ts:293`), 43 stale binary. Fixing the status-bar path to read metadata
   (`messageIndexRows` already carries `content_len`) is independent of this plan and
   should land first — it is the single biggest win on a multi-session machine.

## Ordering

```
Phase 0  (now)           small, fixes a live bug, no architectural commitment
memory   (now, separate) status-bar estimate off projectView; allMessages narrowing
Phase 1  (own session)   remove the inversion; bounded, not sprawling
Phase 2  only if multi-device is actually wanted
Phase 3  after 2
```

Phase 0 is safe to do regardless of what happens to the rest: it improves the current
single-machine product on its own. The memory work is likewise independent — and it is
the item with a measured, user-visible payoff (hundreds of MiB across open sessions),
so it should not wait behind an architectural bet.
