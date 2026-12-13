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

### Phase 1 — extract the owner seam, still in-process

Introduce `SessionOwner` with the `FoxHostApi` shape. Route all 7 `runTurnCore` call
sites through it (`acp/server.ts:365`, `gateway/host.ts:145`, `app.ts:503`,
`app.ts:717`, `loop/steer.ts:432`, `loop/agent.ts:20`, `sdk.ts:185`). No transport,
no new process — purely a seam.

**This is where the risk is.** `src/tui/app.ts` makes **26** direct store calls today:
`getMessage` ×5, `projectDisplay` ×4, `getSession` ×3, `forkSession` ×3,
`applyViewOps` ×3, `kvGet` ×2, `createSession` ×2, `allMessagesLite` ×2,
`listSessions` ×1, `appendOps` ×1. Each must become an owner call or an explicit
replica read. Done badly this is the same class of bug as `d4e1efc` (a stale/wrong
frame), which took a session to find.

**Done when:** the full suite passes AND a real resume → turn → `/undo` → `/restart`
cycle behaves identically with the owner having no privileged access to TUI state.

### Phase 2 — make the owner a process

Owner becomes a daemon, reusing the pool's spawn path (`selfCommand()` already handles
compiled-vs-source). Transport: unix socket, NDJSON, same `Link` shape as
`src/mcp/pool.ts`. Clients subscribe to row notifications; reads stay local.

**The lock is deleted, not patched** — one owner per session turns a PID file into an
in-process map. That is the step that makes cross-device correct instead of requiring
distributed locking.

**Done when:** two TUIs on one session both render live, neither can interleave
writes, and `lock.ts` is gone.

### Phase 3 — transport swap

Only now is a browser/service client possible. `Bun.serve` + WebSocket.

**Auth is a prerequisite, not a follow-up.** `gateway/host.ts` has none today; a unix
socket's filesystem permissions were doing that job implicitly. A WS listener has no
such protection.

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
3. **Phase 1 is the largest diff in this repo** since transcript virtualization, with
   no user-visible payoff. It will look like churn. It deserves its own session and a
   written test list before the first edit.

## Ordering

```
Phase 0  (now)      small, fixes a live bug, no architectural commitment
Phase 1  (own session)  the risky seam; decide only after Phase 0 lands
Phase 2  only if multi-device is actually wanted
Phase 3  after 2
```

Phase 0 is safe to do regardless of what happens to the rest: it improves the current
single-machine product on its own.
