# fox-agent plugins

A plugin is one TypeScript module that default-exports a `FoxPlugin`, plus a static manifest that fox-agent reads BEFORE importing that module. It runs inside fox-agent's own process with the user's credentials, which is why plugins load from the **GLOBAL config only**. A project `fox-agent.toml` cannot introduce one. A project `plugins` array is ignored with a warning; that rule is a security boundary, not a taste choice.

```toml
# ~/.config/fox-agent/config.toml
plugins = ["/abs/path/mytools.ts"]    # ARRAY of paths; ~ expands, relative resolves against this config's directory
disabledPlugins = ["pty"]             # names switched off entirely
```

A manifest is required. For a configured **file entry** `/abs/path/mytools.ts`, the manifest is the sidecar `/abs/path/mytools.plugin.json` and the loader imports the configured file directly (`entry` is metadata only). For a configured **directory entry** `/abs/path/mytools`, the manifest is `/abs/path/mytools/plugin.json` and the loader imports `resolve(configuredDirectory, manifest.entry)`. A directory entry's `entry` must be relative, must resolve inside the configured directory (a `../` escape or another directory is rejected before import), and must use a module extension (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.mts`, `.cjs`).

Relative configured plugin paths resolve against the global config file's directory, never the cwd and never a project directory.

```json
{
  "id": "mytools",
  "version": "1.0.0",
  "entry": "mytools.ts",
  "permissions": ["fs.read", "fs.write", "shell"],
  "contributes": { "tools": ["deploy", "logs"] }
}
```

The manifest names the plugin, its entry point, its declared permissions, and the contribution IDs it provides. Permissions are **declarations only**: the accepted vocabulary is `env`, `network`, `shell`, `fs.read`, `fs.write`, `sessions`, `provider`, `mcp`, `lsp`, `acp`, and `pty`, validated and recorded in the manifest data before import; the current `/plugin` listing does not print them. fox-agent has no default sandbox, no permission prompts, and no permission enforcement: a loaded plugin runs in-process with the user's credentials, so any real security control must be plugin-provided or come from the way fox-agent is run, not from the kernel.

A plugin whose implemented contributions disagree with its manifest gets a warning naming the mismatched IDs (declared but not implemented, or implemented but not declared). A mismatch never fails the load. Function-form `tools` are not statically cross-checked. A plugin without a manifest is skipped with a warning; plugin code must never run before its manifest is read.

There is no `[plugins]` table form: `plugins` is a plain array of module-file or plugin-directory paths. A broken plugin (missing manifest, invalid manifest, throws on import, bad shape) costs a warning, never the run. Editing a plugin file takes effect after `/reload` (plugins re-import on the next turn's registry build).

## The FoxPlugin interface

```ts
export default {
  name: "mytools",                    // required — every warning about this plugin is keyed on it
  tools: [ ... ],                     // extra tools: { def, run(args, ctx) -> ToolResult | string }
                                      // OR a function (current) => Tool[] — receives a
                                      // COPY of the registry at merge time, which is the
                                      // only way to WRAP (shadow) an existing tool
  hooks: {                            // additive patches only (see below)
    onSessionStart, beforeInput, beforeContext, beforeLLMCall, afterLLMCall,
    beforeTool, afterTool, onTurnStart, onTurnEnd, onSessionEnd,
  },
  providers: { myprovider: chatFn },  // custom providers; config `provider = "myprovider"` selects
  themes: { mytheme: {...} },         // TUI themes, selectable via /theme or theme = "mytheme"
  mcpServers: { name: {...} },        // packed MCP servers (explicit config entries win)
  agents: { name: {...} },            // packed task targets (ACP command)
  commands: [ ... ],                  // slash commands through the same result path as built-ins
  statusSegments: { seg: () => "…" }, // status bar slots; statusBar = "... seg ..." shows them
  regions: { name: {...} },           // TUI compositing planes (paint per frame, clip to a rect)
} satisfies FoxPlugin;
```

Lifecycle hooks:

- `onSessionStart` — session metadata; a place to set up state.
- `beforeInput` — before the user's message is stored; the one hook that can rewrite input (`text`) or refuse the turn (`abort`).
- `beforeContext` — before the step's context is assembled; returns view ops (same primitives `ctx` uses) applied before projection, so a fold lands on this step. This is what the bundled `compaction` plugin uses; ops are undoable like any `ctx` edit.
- `onTurnStart` / `onTurnEnd` — once per turn, before the first request and after the loop ends (any outcome).
- `beforeTool` / `afterTool` — around each tool call. `afterTool` runs **between the tool and the transcript write**, so its patched text is the only version in the system.
- `beforeLLMCall` — inspect/patch the outgoing request; may only **append** to the system prompt.
- `afterLLMCall` — observe-only after the model responds for a step (reply text, tool calls, usage, finish reason). Cannot change the step; use it to record or react.
- `onSessionEnd` — session going away (exit, switch, delete). Where the bundled `pty` plugin kills its tmux session and `repl` drops its scratchpad.

Tool shape: `{ def: { name, description, parameters (JSON schema) }, run(args, ctx) → ToolResult | string }`. Return `ok(...)`/`fail("error: …")`; a throw is caught but loses the message the model needs.

Plugin slash commands and status segments re-resolve when plugins reload (`/reload`, or `statsRev` bumps for status slots).

## TUI regions

A plugin can own a band of the screen: `regions: { name: { z, rect, paint } }`. The plane is clip-rect bounded, so a buggy painter cannot scribble outside `rect`.

**`paint` is pull-based: it is a pure function of the state it reads.** It runs once at registration and again whenever a `regionSignal` it read during its previous run changed. The plane is cleared before every call, so draw the region's whole contents, not a delta.

Create your state with `regionSignal` in **module scope** and read it inside `paint`. Reading subscribes; there is no dependency list to keep in sync, and no way to forget one.

```ts
import { regionSignal } from "fox-agent/sdk";

// module scope: a signal created inside paint() would be a fresh one each run
const jobs = regionSignal(0);

const plugin = {
  name: "mine",
  regions: {
    jobs: {
      z: 60,
      rect: [0, 2, 40, 6],
      paint(p) {
        p.text(1, 0, `jobs: ${jobs()}`, S.text); // reading jobs() subscribes
        const lines = p.wrap(summary, p.w - 2, {
          reserve: 2,
          keepLeadSpaces: true,
        });
        lines.forEach((line, i) => p.text(2, 1 + i, line, S.text));
      },
    },
  },
};

// from a tool, a hook, a timer -- any of them repaint the region next frame
jobs(jobs() + 1);
```

`paint` returns nothing; returning `false` no longer hides a region — just skip drawing. A throw is caught and warned once, so a broken painter cannot take down the screen.

`paint` receives a `TuiRegionPlane` with the primitives the built-in regions use — `text`, `fillRow`, `restyle`, `w`/`h`. It also has **`wrap`**, which is the TUI's own wrapper: use it instead of hand-rolling one, or the panel breaks lines one column off from the transcript and the dock.

Reading `p.w` or `p.h` subscribes the region to resizes, so a plugin never has to poll for them.

`wrap(text, width, opts)` options: `reserve` (columns to leave free on the right), `keepLeadSpaces` (preserve indentation), `lossless` (never drop a space that does not fit) and `exactWidth` (use the final column). Wrapping is the same implementation the transcript, the input box and the question wizard use, so a line that fits in one fits in all of them.

### Migrating from the push model

The previous contract handed `paint` a persistent handle to write into at any time, and called it exactly once. If your region stopped updating after upgrading, it was relying on that:

| before                                      | now                                           |
| ------------------------------------------- | --------------------------------------------- |
| `paint` ran once; you wrote cells later     | `paint` runs on every change to what it reads |
| you kept the handle and pushed from a timer | write a `regionSignal`; the region repaints   |
| `paint` returned `false` to hide            | just don't draw                               |

A region that owns no signals still works: it paints once and stays put.

## Why hooks are patch-based, not array-rewriting

`renderContext` guarantees every assistant `tool_call` is followed by its `tool_result`; a provider hard-400s on an orphan. A hook returning a message array would put that invariant in every plugin author's hands. So `beforeLLMCall` may only append to the system prompt and `afterTool` may only replace one tool's output text. Keep the append **byte-stable across steps** or the cached system-prompt prefix is re-billed every step.

## Collisions and shadowing

- A tool named like an existing one **shadows** it (later registration wins) and the collision is warned.
- A plugin tool needs no prompt work: `buildSystemPrompt` derives the roster from the live registry.
- Registering a bundled _provider_ name (`openai-compatible`, `openai-responses`, `anthropic`, `google`) is refused.
- A command colliding with a built-in never fires (warned).

## Bundled plugins

`pty`, `todo`, `fetch`, `repl`, `task`, `question`, `lsp`, `cost`, `compaction`,
`restart`, the four API formats (`bundled:<format>`), the MCP bridge
(`bundled:mcp`) and the provider set (`bundled:providers`). Same `FoxPlugin`
shape and merge path, so `disabledPlugins = ["mcp"]` disconnects every MCP
server, `["pty"]` kills the tmux shell, `["anthropic"]` makes that format
unresolvable. Names accept short (`pty`) or full (`bundled:pty`). The web gateway
is not a plugin — it lives inside the owner daemon (`fox gateway`).

## UI mid-run

`ctx.ui` is a `UiBridge` with `select`, `input` and `wizard`; it exists only on interactive hosts. Check for it and treat an `undefined` answer as "the user cancelled". `question` is the built-in tool over the same bridge.

## Managing plugins

`/plugin` (wizard in the TUI, printed list elsewhere) and `fox plugin` (no TUI) share one implementation: `list`, `on <name>`, `off <name>`, `add <path>`, `rm <name>`, `info <name>`. Flips apply immediately — the host re-reads config after the write. Writes go to the effective global config (`--config`, else `FOX_AGENT_CONFIG`, else the default) with a `.bak` beside it.

## Rules worth remembering

- Test isolation: plugins still load from the path `FOX_AGENT_CONFIG`'s config names — point `FOX_AGENT_CONFIG` at a temp config to isolate.
- Never read project `fox-agent.toml` for plugins — even if a user asks for it, explain the boundary instead.
- Types are re-exported from `fox-agent/sdk`: `FoxPlugin`, `PluginHooks`, `PluginCommand`, every hook context/patch type, `McpServerConfig`, `ExternalAgentConfig`, `Tool`, `ToolContext`, `ok`/`fail`, `ChatFn`, `UiBridge`/`UiStep`.
