---
tags:
  - reference
  - cli
---

# CLI and slash commands

Two surfaces: what you type in a shell before fox-agent starts, and what you type
at the prompt once it is running. `--help` is generated from the same tables this
page documents, so the two cannot drift.

## `fox` with no arguments

Opens the TUI in a new session bound to your current directory. On a first visit
it asks whether the directory is trusted — see the
[security model](../architecture/security.md#the-trust-gate).

## Launch flags

| Flag                     | Does                                                                                                      |
| ------------------------ | --------------------------------------------------------------------------------------------------------- |
| `-c, --continue [n\|id]` | Continue a session: latest, a `fox ls` index, or an id. No argument plus a real terminal opens the picker |
| `--no-tui`               | Plain streaming mode (same as `fox mini`)                                                                 |
| `--trust`                | Mark this directory trusted and skip the prompt                                                           |
| `-p, --print [prompt]`   | Run one prompt headless, print the answer, exit. Reads stdin when no prompt is given or stdin is piped    |
| `--json`                 | With `-p`: emit NDJSON agent events instead of text                                                       |
| `--acp`                  | Serve the Agent Client Protocol on stdio                                                                  |
| `-h, --help`             | Usage overview, or one subcommand's help when it follows a subcommand                                     |
| `-v, --version`          | Print the version and exit without evaluating the application                                             |

`--version` and `--help` are answered before the store, the turn loop or any
tool is loaded, so they work in a broken checkout — and stay fast enough to call
from a shell prompt.

## Overrides

Each overrides the same config key for this run only. None of them are written
back to a file.

| Flag                        | Config key                |
| --------------------------- | ------------------------- |
| `--model <id>`              | `model`                   |
| `--provider <p>`            | `provider`                |
| `--base-url <u>`            | `baseUrl`                 |
| `--max-steps <n>`           | `maxSteps`                |
| `--retry-limit <n>`         | `retryLimit`              |
| `--compact-warn-at <f>`     | `compactWarnAt`           |
| `--compact-ctx-only-at <f>` | `compactCtxOnlyAt`        |
| `--request-timeout-ms <n>`  | `requestTimeoutMs`        |
| `--config <path>`           | which config file to read |

An unknown flag is a hard error naming the flag, the command that rejected it,
and where the full list lives — never a silent ignore.

## Subcommands

| Command                                      | Does                                                                                                              |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `fox ls`                                     | List sessions, most recently worked-in first, across all directories. Pass an index to resume it: `fox -c 2`      |
| `fox plugin [on\|off\|add\|rm\|info <name>]` | List plugins and switch them without the TUI. Names accept `pty`, `bundled:pty`, a plugin's own name, or its path |
| `fox export <id\|current> [file]`            | Pack a session's database into a `.zip` to move to another device                                                 |
| `fox import <file.zip>`                      | Install a session exported elsewhere; it lands under its own id                                                   |
| `fox share [file]`                           | Render a session as one self-contained offline HTML file                                                          |
| `fox upgrade [beta\|<version>]`              | Self-update from GitHub releases. `--beta` takes the newest prerelease                                            |
| `fox mini`                                   | Plain streaming REPL — no TUI, no markdown                                                                        |
| `fox json`                                   | Same as `--json`: NDJSON events                                                                                   |
| `fox acp`                                    | Same as `--acp`                                                                                                   |
| `fox gateway [--port N] [--hostname H] [--open]` | Start the web UI **inside the owner daemon** (stays running after the command exits); `--status` / `--stop` manage it |

`export`, `import` and `share` also exist as slash commands inside a session, and
both spellings go through the same implementation.

### Gateway (`[gateway]`)

The web gateway runs **inside the owner daemon**, not in a separate process:
turns, sessions, model switches, slash commands and plugins are shared live
with TUI windows on the same session. Configure it in global `config.toml`:

```toml
[gateway]
autoStart = true      # start listening whenever the owner daemon boots
port = 8787
hostname = "127.0.0.1"
# authToken = "secret"  # optional; otherwise a token is generated and persisted
# noAuth = true         # explicit opt-out (loopback binds only)
```

**Authentication is on by default.** With no `authToken` set, the first start
generates a random token and stores it 0600 at `$FOX_AGENT_HOME/gateway-token`;
`fox gateway` prints the URL carrying it once (`/?token=…`), the WS upgrade
swaps that for an HttpOnly session cookie, and the page scrubs the token from
the address bar. Programmatic clients send `Authorization: Bearer <token>` or
`?token=` on the WebSocket URL. `noAuth = true` is the only way to turn auth
off, and a non-loopback `hostname` with no token is refused at start (the
gateway refuses to bind `0.0.0.0` unauthenticated).

Browser requests are same-origin only: an `Origin` header is allowed only when
its host:port equals the request `Host` **and** that host is loopback or the
configured bind host (a DNS-rebinding page is rejected). Native clients send no
`Origin` and pass.

`[gateway]` is global-only — a project's `fox-agent.toml` cannot bind a socket.

Commands that change the machine (`/upgrade`, `/login`, `/plugin add`,
`/settings`, `/export`, `/import`, `/share`, `/reload`, `/theme`, `/thinking`,
`/prune`, `/delete`, `/init`) are refused over the gateway's `command.run`
(`CommandSpec.mutates`) — run them in the terminal.

### Customizing the gateway UI later (no rebuild)

- Set `[gateway] uiDir = "/path/to/my-ui"` in global `config.toml`. The daemon
  serves `ui.html` and any static assets from that directory live from disk
  (`cache-control: no-store`), falling back to the built-in UI for files you
  don't provide (`ui.css`, `markdown.js`, `transport.js`, etc.). Changes show up
  on browser refresh — no `fox` rebuild needed.
- `GET /api/capabilities` returns the protocol manifest (RPC methods, HTTP
  routes, push events, agent event types). The WebSocket `hello` frame carries
  `capabilities` (the method list) and `protocol` (the same manifest).
- The sidebar loads in pages: `sessions.folders` returns one row per cwd
  (`cwd`, `count`, `updatedAt`, `running`), and `sessions.list` takes
  `{ cwd?, limit, offset, page: true }` to answer `{ items, hasMore }` for one
  folder. Called without `page: true` it stays a flat array of sessions.
  `GET /api/folders` and `GET /api/sessions?cwd=&limit=&offset=` mirror both.
- Load `/transport.js` in any custom UI (or Tauri/Electron shell): it provides
  `window.FoxTransport.create()` with `request(method, params)` and
  `onMessage(fn)`, working over WebSocket in browsers/PWAs and over native IPC
  bridges when wrapped in Tauri (`window.__TAURI__`) or Electron
  (`window.FoxDesktop`). Browser requests are same-origin only (see above);
  native clients send no `Origin` and pass.
- Workspace reads (`workspace.info`, `workspace.diff`, `workspace.tree`,
  `files.at`) take a `sessionId`, never a `cwd` — the daemon resolves the
  directory from the session. `@path` mentions in a gateway turn only inline
  files inside the session's cwd.
- `/theme` from the web UI is a local browser preference; the TUI's global
  theme is not touched.

The PWA manifest and service worker are served at `/manifest.webmanifest` and
`/sw.js`, so the gateway is installable as an app straight from a browser.

## Slash commands

`/help` lists these, and the hint popup derives from the same table, so the list
in a session and the list on this page cannot disagree.

### Session

| Command                            | Does                                                                             |
| ---------------------------------- | -------------------------------------------------------------------------------- |
| `/new`                             | Start a fresh session                                                            |
| `/sessions`, `/ls`                 | Browse sessions — switch, fork, delete. Accepts `[id\|n]` to jump straight there |
| `/fork [N\|id]`                    | Fork this session at row N, or another session by id                             |
| `/delete <id\|n> yes`              | Delete another session for good. Refuses the one you are in                      |
| `/export [file]`, `/import <file>` | Move a session as a `.zip`                                                       |
| `/share [file]`                    | One offline HTML file — the one to use for showing someone a transcript          |
| `/exit`, `/quit`                   | Quit                                                                             |

### Context

| Command                  | Does                                                 |
| ------------------------ | ---------------------------------------------------- |
| `/ops`                   | Show what surgery `ctx` has done                     |
| `/undo`                  | Revert the last view op                              |
| `/view`                  | Preview the visible nodes with role and preview text |
| `/prune [compact] [yes]` | Reclaim the disk hidden context leaves behind        |
| `/todo`, `/todos`        | The agent's current task list                       |
| `/usage`                 | Token totals and budget                             |
| `/mcp [server]`          | MCP server health: state, tool count, last error    |
| `/redo`                  | Redo a context edit you undid                       |
| `/continue`              | Resume the turn where it stopped — no user message  |

`/continue` starts a turn with no user message: it hangs off the last message
the model actually saw, so after a tool call it simply answers that result.
When the turn stopped with a thinking block followed by an empty reply, the
empty reply is dropped (a view op — `/undo` brings it back) and the reasoning
rides back as an assistant prefill, so the model carries that thought on
instead of starting it over. On an empty session there is nothing to hang off
and `/continue` simply starts a turn.

### Configuration

| Command                                                       | Does                                                                                                                                          |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `/model [profile/][name]`                                     | Show or switch this session's model. The picker lists every logged-in provider's models; per-session (never written to the global config)     |
| `/login`                                                      | Provider credentials — a wizard in the TUI, `key=value` pairs elsewhere                                                                       |
| `/thinking [off\|minimal\|low\|medium\|high\|xhigh\|default]` | Reasoning effort                                                                                                                              |
| `/theme [name]`                                               | Color theme; bare opens a searchable chooser                                                                                                  |
| `/settings [key[=value]]`                                     | Scalar config knobs — see below                                                                                                               |
| `/plugin [on\|off\|add\|rm\|info]`                            | Manage plugins                                                                                                                                |
| `/reload`                                                     | Re-read config and re-apply model, theme, caps and plugins; also asks the session owner daemon (which owns the MCP children) to reload itself in place |
| `/upgrade [beta\|<version>]`                                  | Self-update                                                                                                                                   |
| `/init [focus]`                                               | Analyze the repo and write or update `AGENTS.md`                                                                                              |

`/model`, `/theme` and `/thinking` have their own commands rather than being
`/settings` keys because each opens a chooser. `/model` applies to the current
session only; `/theme` and `/thinking` save globally.

Bundled plugins contribute commands too — `/cost`, `/compact`, `/restart` — and
`/help` prints them in a separate `plugin commands:` section. Disabling the
plugin (`disabledPlugins`) removes its command.

## `/settings` keys

`/settings` with no argument lists every key with its current value and default.

| Key                   | Default                  | Range                                 |
| --------------------- | ------------------------ | ------------------------------------- |
| `maxSteps`            | `0`                      | `>= 0`; `0` = unlimited               |
| `retryLimit`          | `3`                      | `0`–`20`                              |
| `compactWarnAt`       | `0.8`                    | `(0, 1]`                              |
| `compactCtxOnlyAt`    | `0.9`                    | `(0, 1]`                              |
| `requestTimeoutMs`    | `120000`                 | `>= 0`; `0` = never                   |
| `toolOutputCap`       | `30000`                  | `>= 1000`                             |
| `readCap`             | `50000`                  | `>= 1000`                             |
| `toolPresentationCap` | `60000`                  | `>= 0`; `0` = never truncate          |
| `searchLimit`         | `500`                    | `>= 1`                                |
| `searchHidden`        | `false`                  | bool                                  |
| `mediaWebp`           | `true`                   | bool                                  |
| `sessionListLimit`    | `0`                      | `>= 0`; `0` = every session           |
| `tuiCollapsedChars`   | `240`                    | `>= 40`                               |
| `tuiKeptChars`        | `4000`                   | `>= 200`                              |
| `tuiScrollStep`       | `2`                      | `1`–`40`                              |
| `tuiScrollbar`        | `true`                   | bool                                  |
| `tuiFrameMs`          | `16`                     | `8`–`250`                             |
| `statusBar`           | `cwd provider model ctx cost` | space-separated segment names    |
| `contextMarkers`      | `true`                   | bool                                  |
| `diagnostics`         | `true`                   | bool                                  |
| `acpHistory`          | `full`                   | `full`, `last`, or a positive integer |

```
/settings                     # list everything
/settings compactWarnAt=0.7   # validated, saved globally, applied live
/settings compactWarnAt=      # reset to the default
```

`statusBar` accepts `cwd provider model ctx cost` plus any segment a plugin
registers through `statusSegments`. (`cost` comes from the bundled cost plugin;
disable the plugin and the segment disappears.)

## Exit codes

| Code     | Meaning                                                                                                          |
| -------- | ---------------------------------------------------------------------------------------------------------------- |
| `0`      | Success — including a headless run that answered                                                                 |
| `1`      | A usage error (unknown flag or subcommand), a config that fails to parse, or `-c` in a directory with no history |
| non-zero | A provider or tool failure surfaced in a headless run                                                            |

## Related

- [Quickstart](../getting-started/quickstart.md) — the first five minutes.
- [Configuration](../configuration/index.md) — the same keys, in TOML.
- [The TUI](../tui/index.md) — keybindings once you are inside.
