---
tags:
  - plugins
---

# Plugins

A plugin is one TypeScript module with a default export, plus a static manifest
that fox-agent reads before importing that module. It can add tools, hook
the turn loop, register providers and themes, pack MCP servers and delegation
targets, and add slash commands.

It runs **inside fox-agent's own process**, with your credentials. That single
fact explains the rule that follows.

## Load it

```toml
# ~/.config/fox-agent/config.toml
plugins = ["~/my-fox-plugin.ts"]     # ~ expands; relative paths resolve against this config's directory
```

**Global config only.** A `plugins` entry in a project `fox-agent.toml` is
ignored, with a warning saying so.

### Manifest first

Every configured entry is validated against a static manifest before its code is
imported. There are two entry forms.

**File entry** — configure the module file and put its manifest in a sidecar:

```toml
plugins = ["~/my-fox-plugin.ts"]     # manifest: ~/my-fox-plugin.plugin.json
```

```json
{
  "id": "my-fox-plugin",
  "version": "1.0.0",
  "entry": "my-fox-plugin.ts",
  "permissions": [],
  "contributes": { "tools": ["ping"] }
}
```

For a file entry the loader imports the configured file itself; `entry` is
metadata only.

**Directory entry** — configure the directory and put `plugin.json` inside it:

```toml
plugins = ["~/my-fox-plugin"]        # manifest: ~/my-fox-plugin/plugin.json
```

```json
{
  "id": "my-fox-plugin",
  "version": "1.0.0",
  "entry": "index.ts",
  "permissions": ["fs.read"],
  "contributes": { "tools": ["ping"] }
}
```

For a directory entry `manifest.entry` is required, must be relative, must
resolve inside the configured directory (a `../` escape is rejected before
import), and must have a module extension (`.ts`, `.tsx`, `.js`, `.jsx`,
`.mjs`, `.mts`, `.cjs`). The loader imports exactly that resolved path.

The manifest `id` must match the plugin module's `name`. A missing or invalid
manifest skips the plugin with a warning; plugin code never runs before its
manifest is read. Relative configured paths resolve against the directory of the
global config file, so a relative entry means the same location regardless of
where you started `fox`.

### Permissions are declarations only

`permissions` accepts `env`, `network`, `shell`, `fs.read`, `fs.write`,
`sessions`, `provider`, `mcp`, `lsp`, `acp`, and `pty`.

These values are declarations, not a security boundary. fox-agent has **no
default sandbox, no permission prompts, and no permission enforcement**: a
loaded plugin is imported into fox-agent's process and can do anything the
process can. Permissions are validated against that vocabulary and recorded in
the plugin's manifest data, which is useful when auditing a plugin before you
install it; the current `/plugin` listing does not print them. If you want runtime
isolation, that has to come from the plugin's own design or from how you run
fox-agent, not from the kernel.

A plugin whose runtime contributions disagree with its manifest's `contributes`
gets a warning naming the mismatched IDs (declared but not implemented, or
implemented but not declared). A mismatch never fails the load. Function-form
`tools` are not statically cross-checked.

**Duplicate entries.** If two configured spellings resolve to the same manifest
`id`, composition fails closed: none of the configured external plugins load.
Remove the duplicate entry. The warning names both paths.

### Why global-only

Every other extension point — `[mcpServers.*]`, `[agents.*]`, `[lsp.*]` — spawns a
_child process_. A plugin cannot be sandboxed that way: it is imported into
fox-agent's own process and gets your whole environment, including your API key.
So "clone a repo, cd in, run fox" must not be able to execute that repo's code.
Naming a plugin is a decision about your machine, and it lives in the file only
you write.

## The interface

```ts
import type { FoxPlugin } from "fox-agent/sdk";

const plugin: FoxPlugin = {
  name: "mine", // required; every warning about this plugin is keyed on it

  // structurally identical to a built-in tool — no adapter layer.
  // An array, OR a function of the registry as it stands at merge time (below).
  tools: [
    {
      def: {
        name: "ping",
        description: "...",
        parameters: { type: "object", properties: {} },
      },
      async run(args, ctx) {
        return { ok: true, output: "pong" };
      },
    },
  ],

  hooks: {
    onSessionStart({ sessionId, cwd, model }) {
      /* fires once, on a session's first turn */
    },
    beforeLLMCall({ sessionId, step, messages, tools }) {
      return { appendSystem: "extra guidance" };
    },
    afterTool({ sessionId, name, args, ok, output }) {
      return { output: `[seen] ${output}` };
    },
  },

  providers: {
    // keyed by the `provider` config value
    async *["mine-gateway"](cfg, messages, tools, signal) {
      /* yield StreamEvents */
    },
  },

  // integration packs: MCP servers and task agents without a config file.
  // Explicit config wins on collision, and the collision is reported.
  mcpServers: {
    pg: { command: "mcp-postgres", args: ["postgres://..."] },
  },
  agents: {
    reviewer: { command: "claude-code-acp", args: ["--acp"] }, // any ACP agent
  },

  // slash commands, run through the same result as built-ins
  commands: [
    {
      name: "/deploy",
      description: "ship it",
      run: (arg, { sessionId, cwd }) => ({
        handled: true as const,
        output: `deploying ${cwd}...`,
      }),
    },
  ],

  // extra status-bar slots; `statusBar = "... mine ..."` shows them
  statusSegments: { mine: () => "ok" },
};

export default plugin;
```

The types (`FoxPlugin`, `PluginHooks`, `PluginCommand`, `McpServerConfig`,
`ExternalAgentConfig`, and the context/patch types for each hook) are re-exported
from `fox-agent/sdk`, alongside `Tool`, `ToolContext`, `ok`/`fail`, `ChatFn` and
`UiBridge`/`UiStep`.

### Session and turn machinery

A plugin can also drive whole sessions without importing `src/loop/*`. All of
these come from `fox-agent/sdk`:

- **Lifecycle:** `createSession`, `getSession`, `listSessions`,
  `forkSession(sourceId, uptoSeq?)` — clones a session up to a message seq.
- **Turns:** `runTurnOn(sessionId, prompt, { provider, config, signal, onEvent,
turn })` runs a turn on an existing session and resolves with the reply text,
  finish reason and usage. Turn locks and the turn registry are per-session, so
  a plugin can run a turn on a fork in the background while the user keeps
  working in the original session. Pass `ctx.provider` from a command context —
  it is already routed with session headers.
- **Busy state & delivery:** `turnRunning(sessionId)`, and
  `steer(sessionId, text)` to queue text for a session's agent.
- **View & ops:** `projectView`, `visibleNodes`, `applyViewOps`, `undoOp`,
  `redoOp` — plugins get typed ops, never a raw SQL handle, so the append-only
  log + reversible view-op invariants hold.
- **Providers:** `resolveChat` and `routeConfig` for a plugin's own LLM calls.

## Hooks are additive by design

`beforeLLMCall` can only **append** to the system prompt, and `afterTool` can only
**replace one tool's output text**. Neither can reorder or drop messages.

That is deliberate. `renderContext` guarantees every assistant `tool_call` is
followed by its `tool_result`, and a provider hard-400s on an orphan. A hook that
returned a message array would put that invariant in every plugin author's hands,
with a failure that surfaces as an opaque API error naming nothing. `messages` is
still passed in full, so a hook can decide _with_ it.

One rule attaches to that append: **keep it byte-stable across steps**. The system
prompt is the provider's cached prefix, so a hook that injects a clock, a counter
or any other live value re-bills the system prompt _and every message behind it_
on every step. That is exactly the defect the live context figure had before it
moved to the message tail.

`afterTool` runs between the tool and the transcript write, so the patched text is
the only version in the system: what gets stored, what the model reads on the next
step, and what the `tool_end` event reports are the same string.

## The lifecycle hooks

| Hook             | Fires                                                    | Can                         |
| ---------------- | -------------------------------------------------------- | --------------------------- |
| `onSessionStart` | Once, on a session's first turn                          | Initialize state            |
| `onTurnStart`    | Once per turn, after the user message is stored          | Prepare per-turn state      |
| `beforeTool`     | Before each tool call                                    | Patch the call              |
| `afterTool`      | After each tool, before the transcript write             | Patch the output text       |
| `beforeLLMCall`  | Before each provider request                             | Append to the system prompt |
| `onTurnEnd`      | Once per turn — any outcome, including errors and aborts | Clean up                    |
| `onSessionEnd`   | Session going away: exit, session switch, or delete      | Release what you hold       |

`onSessionEnd` is the seam that makes bundled plugins ordinary: the `pty` plugin
kills its tmux session there, and `repl` drops its scratchpad there. No special
case in the harness.

## Failure is always a warning, never a throw

A plugin that throws at import, exports the wrong shape, or points at a missing
file costs you one `warn` line at the top of the turn — the same treatment an
unreachable MCP server gets.

A hook that throws mid-turn is caught per call, so a typo in `afterTool` cannot
take down a turn that has already done real work.

## Wrapping a tool instead of replacing it

`tools` may be a **function** of the registry as it stands at merge time. That is
the only moment a plugin can still _see_ the tool it is about to shadow, which is
what makes a wrapper possible — the alternative, replacing `exec` with your own
implementation of `exec`, would have every guard reimplement the thing it guards
and then drift from it.

```ts
export default {
  name: "guard",
  // current: a COPY of the registry, in precedence order (MCP → bundled → you)
  tools: (current: ReadonlyMap<string, Tool>) => {
    const inner = current.get("exec");
    if (!inner) return [];
    return [
      {
        def: inner.def, // same def: the prompt cache is untouched
        async run(args, ctx) {
          const veto = check(args, ctx); // your policy
          return veto ?? inner.run(args, ctx); // fall through to the real tool
        },
      },
    ];
  },
} satisfies FoxPlugin;
```

Two rules keep this honest:

- **Reuse `inner.def`.** A new description or schema for a shadowed tool changes
  what the model sees, which invalidates the cached system prompt for no gain.
- **The map is a copy.** Read it; mutating it does nothing. Your return value is
  the only channel, same as every hook.

Registering the tool under a _different_ name (say `exec_ro` beside the real
`exec`) works too, and costs a second entry in the model's roster — usually the
wrong trade, since the model will pick whichever name it likes.

## Names, shadowing and collisions

- A plugin tool needs no prompt work: `buildSystemPrompt` derives the roster from
  the live registry, so the tool appears automatically.
- A plugin registering a name that already exists **shadows** it, and the
  collision is reported as a warning — allowed, but never silent.
- Registering a bundled _provider_ name (`openai-compatible`,
  `openai-responses`, `anthropic`, `google` — the `bundled:providers` plugin) is
  refused.
- A command colliding with a built-in never fires (also warned).

## Bundled plugins

`pty`, `todo`, `fetch`, `repl`, `task`, `question`, `lsp`, `cost`, `compaction`,
`gateway` ship as plugins, as does each API format (`bundled:openai-compatible`,
`bundled:openai-responses`, `bundled:anthropic`, `bundled:google`), the MCP bridge
(`bundled:mcp`) and the provider set (`bundled:providers`) — same `FoxPlugin`
shape, same merge path.

So a user plugin shadows a bundled capability, and `disabledPlugins` switches one
off, exactly the way it does any other:

```toml
disabledPlugins = ["mcp"]        # disconnect every MCP server
disabledPlugins = ["pty"]        # no tmux shell
disabledPlugins = ["anthropic"]  # that format stops resolving
```

## A plugin tool can ask the user questions

`ctx.ui` is a `UiBridge` with `select` (an option menu), `input` (a text field,
optionally masked) and `wizard` (a multi-step mix of both). It exists only on
interactive hosts — check for it, and treat an `undefined` answer as "the user
cancelled". The same bridge backs the built-in [`question`](../tools/question.md)
tool.

## Managing plugins

`/plugin` lists everything — bundled capabilities plus configured files — with
what each contributes and whether it is on or off. In the TUI it opens the same
select-step wizard `/model` and `/login` use; elsewhere it prints the same list.

```
/plugin                       # list (wizard in the TUI)
/plugin on pty                # switch on; /plugin off pty to switch off
/plugin add ~/extra.ts        # install a file (must exist)
/plugin rm extra              # uninstall (clears its off-switch too)
/plugin info pg               # source, status, contributions, warnings
```

`fox plugin` does the same without entering the TUI, in terminal colors when
stdout is a TTY (piped output stays plain; `NO_COLOR` respected).

Flips apply immediately — the host re-reads the config right after the write, so
the next turn runs the new set. Names accept the short form (`pty`), the full form
(`bundled:pty`), the plugin's own name, or the configured path and its
basename/stem; an ambiguous spelling lists candidates instead of guessing. All
writes go to the effective global config (`--config`, else `FOX_AGENT_CONFIG`,
else the default) with a `.bak` beside it.

## Writing one: the short version

1. Write `~/my-fox-plugin.ts` with a default export that has a `name`.
2. Write `~/my-fox-plugin.plugin.json` with the same `id` (or use a
   `~/my-fox-plugin/` directory with `plugin.json` and a relative `entry`).
3. Add the path to `plugins` in `~/.config/fox-agent/config.toml`.
4. `/reload`.
5. `/plugin info my-fox-plugin` to confirm what it contributed.

If something is wrong, the warning at the top of the turn will name the plugin.
