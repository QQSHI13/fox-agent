import type { ToolDef } from "../providers/types.ts";
import type {
  Config,
  ExternalAgentConfig,
  McpServerConfig,
} from "../core/config.ts";
import type { ToolContext, ToolResult } from "../core/tool.ts";
import type { Tool } from "../core/tool.ts";
import { COMMANDS } from "../commands.ts";
import * as F from "./files.ts";
import { execDef, execRun } from "./exec.ts";
import { cleanupPty, ptySessionName } from "../plugins/bundled/pty.ts";

import { ctxDef, ctxRun } from "./ctx.ts";
import { mcpTools, closeMcp } from "../mcp/client.ts";
import { poolTools } from "../mcp/pool.ts";
import { loadPlugins, setActivePlugins } from "../plugins/load.ts";
import { bundledPlugins, bundledDisabled } from "../plugins/bundled.ts";
import {
  BUNDLED_PROVIDER_PLUGIN_NAMES,
  bundledProviderPlugins,
} from "../providers/bundled.ts";
import type { FoxPlugin } from "../plugins/types.ts";
import {
  setCustomProviders,
  setDisabledBundledProviders,
} from "../providers/index.ts";
import type { ChatFn } from "../providers/types.ts";
import { shutdownLsp } from "../lsp/client.ts";

export type { Tool, ToolContext, ToolResult } from "../core/tool.ts";

/**
 * The core tool set — the ones that are the harness itself (files, exec,
 * context editing). pty, todo, fetch, repl and task ship as bundled plugins
 * instead (see src/plugins/bundled.ts), so they can be shadowed or disabled.
 * task's ACP delegation lives behind that plugin: the client stays in
 * src/acp/client.ts, but the tool that reaches it is a
 * plugin like any other, and the ACP *server* (fox acp) stays in core.
 */
export function baseRegistry(): Map<string, Tool> {
  const map = new Map<string, Tool>();
  const add = (
    def: ToolDef,
    run: (args: any, ctx: ToolContext) => Promise<ToolResult | string>,
  ) => map.set(def.name, { def, run });
  add(F.readDef, F.readRun);
  add(F.writeDef, F.writeRun);
  add(F.editDef, F.editRun);
  add(F.globDef, F.globRun);
  add(F.grepDef, F.grepRun);
  add(execDef, execRun);
  add(ctxDef, ctxRun);
  return map;
}

/**
 * Resolve one plugin's `tools` contribution against the registry as it stands.
 *
 * The single place the list-or-function union is unwrapped, so every caller
 * agrees on the rule: a function receives a COPY of the current registry — the
 * only moment the tool it is about to shadow is still reachable — and returns
 * the tools to merge. A list is returned as-is.
 */
export function pluginTools(
  p: FoxPlugin,
  current: ReadonlyMap<string, Tool>,
): Tool[] {
  if (typeof p.tools === "function") return p.tools(new Map(current));
  return p.tools ?? [];
}

/**
 * base + bundled plugin tools — the full built-in set with no config in play.
 * Tests and embedders that want "everything fox-agent ships" without a config
 * file use this; `buildRegistry` is the real path.
 */
export function defaultRegistry(): Map<string, Tool> {
  const map = baseRegistry();
  for (const p of bundledPlugins())
    for (const t of pluginTools(p, map)) map.set(t.def.name, t);
  return map;
}

/**
 * Collect the custom (plugin-registered) providers from a set of plugins and
 * register them. One copy of the rule — `buildRegistry` and the turn loop's
 * registry-override path both used to hand-roll this loop, able to drift.
 * `setCustomProviders` already refuses the reserved bundled names, so the
 * only filter here is "is it actually a function".
 */
export function registerPluginProviders(plugins: FoxPlugin[]): void {
  const custom = new Map<string, ChatFn>();
  for (const p of plugins) {
    for (const [name, fn] of Object.entries(p.providers ?? {})) {
      if (typeof fn === "function") custom.set(name, fn);
    }
  }
  setCustomProviders(custom);
}

/**
 * Full registry: built-ins + MCP servers + plugin tools, all from config.
 * `exclude` names tools to drop; nothing in fox-agent uses it now that delegation is a
 * separate process with its own full registry (`src/tools/task.ts`), and it is
 * kept only as a general facility for an embedder that wants a reduced tool set.
 * Note that a reduced registry is *safe* to build — `buildSystemPrompt` gates
 * every tool-specific section on what is actually present — but it is no longer
 * how subagents work.
 *
 * Returns MCP connection warnings, plugin load warnings and any config warnings
 * so the caller can surface them all as `warn` at the top of the turn.
 */
export async function buildRegistry(
  cfg: Config,
  exclude?: Set<string>,
): Promise<{
  tools: Map<string, Tool>;
  warnings: string[];
  plugins: FoxPlugin[];
  agents: Record<string, ExternalAgentConfig>;
}> {
  const map = baseRegistry();

  // `?? []` on both: `Config` is public surface an embedder (or a test) may build
  // by hand, and a config written before these fields existed must degrade to
  // "no warnings, no plugins" rather than crash the registry build.
  const warnings: string[] = [...(cfg.warnings ?? [])];
  const disabled = cfg.disabledPlugins ?? [];

  // User plugins load before anything connects: a plugin may pack MCP servers
  // and delegation targets alongside its tools, and those merge before
  // mcpTools dials out. Bundled plugins first, through the exact merge path
  // user plugins take.
  const { effectiveConfigPath } = await import("../core/config.ts");
  const { dirname } = await import("node:path");
  const res = await loadPlugins(
    cfg.plugins ?? [],
    dirname(effectiveConfigPath()),
    disabled,
  );
  warnings.push(...res.warnings);
  const plugins: FoxPlugin[] = [
    ...bundledPlugins().filter((p) => !bundledDisabled(p.name, disabled)),
    ...bundledProviderPlugins(),
    ...res.plugins,
  ];

  // Integration packs: plugin-contributed servers merge under explicit config —
  // a config file names what the user chose, a pack only suggests. Collisions
  // are reported, never silent.
  const packedServers = new Map<string, string>(); // server name -> plugin name
  for (const p of res.plugins) {
    for (const [name, s] of Object.entries(p.mcpServers ?? {})) {
      if (
        !s ||
        typeof s !== "object" ||
        typeof (s as { command?: unknown }).command !== "string"
      )
        continue;
      if (!packedServers.has(name)) packedServers.set(name, p.name);
    }
  }
  const servers: Record<string, McpServerConfig> = {};
  for (const [name, pluginName] of packedServers) {
    const pack = res.plugins.find((p) => p.name === pluginName)!;
    servers[name] = (pack.mcpServers as Record<string, McpServerConfig>)[name];
  }
  for (const [name, s] of Object.entries(cfg.mcpServers ?? {})) {
    if (packedServers.has(name))
      warnings.push(
        `mcp server '${name}' is configured explicitly — plugin-packed server ignored`,
      );
    servers[name] = s;
  }

  // Same merge for delegation targets (ACP `command` entries).
  // Returned for the turn loop: `task` reads the merged table, so a packed
  // remote agent is delegable with no config file.
  const agents: Record<string, ExternalAgentConfig> = {};
  for (const p of res.plugins) {
    for (const [name, a] of Object.entries(p.agents ?? {})) {
      if (!a || typeof a !== "object") continue;
      // "default" is fox-agent delegating to itself and is synthesized at call
      // time, so it is not a name a plugin may rebind either
      if (name === "default") {
        warnings.push(
          `plugin '${p.name}' agent 'default' ignored — that name is fox-agent itself`,
        );
        continue;
      }
      if (agents[name]) continue; // first pack wins; reported below at the collision site
      agents[name] = a as ExternalAgentConfig;
    }
  }
  for (const [name, a] of Object.entries(cfg.agents ?? {})) {
    if (agents[name])
      warnings.push(
        `agent '${name}' is configured explicitly — plugin-packed agent ignored`,
      );
    agents[name] = a;
  }

  // MCP enters the registry as the bundled:mcp plugin — same merge path and
  // override warnings as every other tool source, and `disabledPlugins`
  // switches the whole bridge off. First in the list: least specific wins.
  const mcpPlugin: FoxPlugin = { name: "bundled:mcp", tools: [] };
  if (bundledDisabled("mcp", disabled)) {
    closeMcp(); // an earlier config may have connected; detached reap, don't leak the children
  } else {
    // The daemon owns the MCP children (folded into the session owner): this
    // runs per TURN, so without it each window/subagent dials its own children
    // (~58 MiB and a 30-45s handshake each). A null answer means no daemon
    // could be reached, and we dial locally exactly as before.
    const pooled =
      cfg.mcpSharedPool === false ? null : await poolTools(servers);
    const mc = pooled ?? (await mcpTools(servers));
    warnings.push(...mc.warnings);
    mcpPlugin.tools = [...mc.tools.values()];
  }
  plugins.unshift(mcpPlugin);

  const mergeTools = (owner: string, list: Tool[] | undefined) => {
    for (const t of list ?? []) {
      // Later registration wins, so a plugin can deliberately shadow a built-in
      // or an MCP tool. Reported either way: overriding `write` is a legitimate
      // thing to want and an accident that would otherwise be invisible.
      if (map.has(t.def.name))
        warnings.push(
          `plugin '${owner}' overrides existing tool '${t.def.name}'`,
        );
      map.set(t.def.name, t);
    }
  };
  // Precedence, least to most specific: MCP bridge, bundled plugins, user plugins.
  //
  // `tools` may be a function of the registry as it stands here — that is the
  // only moment a plugin can still SEE the tool it is about to shadow, which is
  // what makes wrapping (rather than replacing) possible. The copy is deliberate:
  // a plugin reads the registry, it does not mutate it mid-drain.
  for (const p of plugins) mergeTools(p.name, pluginTools(p, map));

  // A plugin command colliding with a built-in never fires (the built-in wins
  // in runSlashCommand), so the collision is reported here rather than failing
  // silently the first time it is typed.
  const builtinWords = new Set(
    COMMANDS.flatMap((c) => [
      c.name.toLowerCase(),
      ...(c.aliases ?? []).map((a) => a.toLowerCase()),
    ]),
  );
  for (const p of plugins) {
    for (const c of p.commands ?? []) {
      if (builtinWords.has(c.name.toLowerCase()))
        warnings.push(
          `plugin '${p.name}' command '${c.name}' collides with a built-in and never fires`,
        );
    }
  }

  // providers are registered even when a plugin contributes no tools
  registerPluginProviders(plugins);
  // a switched-off bundled format stops resolving — /plugins off anthropic
  // means provider=anthropic no longer exists, honestly listed as missing
  setDisabledBundledProviders(
    BUNDLED_PROVIDER_PLUGIN_NAMES.filter((n) =>
      bundledDisabled(n, disabled),
    ).map((n) => n.replace(/^bundled:/, "")),
  );
  // plugin themes become selectable via `/theme` / the `theme` config key
  const { registerThemes } = await import("../tui/themes.ts");
  for (const p of plugins) if (p.themes) registerThemes(p.themes);
  // lifecycle events outside the turn loop (session switch/exit) fire on this set
  setActivePlugins(plugins);

  if (exclude) for (const name of exclude) map.delete(name);
  return { tools: map, warnings, plugins, agents };
}

/**
 * Exit-path concurrency: the slow closers (plugin session-end hooks, MCP
 * children, the polite per-server LSP exit window) used to run strictly after
 * the TUI had torn down its screen and printed the resume hint — serially that
 * read as a hang after exit. beginShutdown starts the work the moment exit is
 * requested so it overlaps the terminal teardown; the caller's awaited
 * shutdownTools then joins the same in-flight promise instead of running a
 * second pass. Idempotent: the first caller's sessionId wins, which is the
 * live one. Test seams reset it via resetShutdownForTests.
 */
let shutdownInFlight: Promise<void> | null = null;
export function beginShutdown(sessionId: string): Promise<void> {
  if (!shutdownInFlight)
    shutdownInFlight = shutdownTools(sessionId).catch(() => {});
  return shutdownInFlight;
}

/**
 * Process-wide cleanup for a front end that does NOT own the session's turns.
 *
 * Turns run on the owner daemon, so the daemon creates the session's resources
 * (its pty/tmux, its repl scratchpad) and the daemon is the one that tears them
 * down — on a session switch, a delete, or its own exit. A window that is just
 * a client closing must NOT run the session teardown: that would kill a tmux a
 * live turn is still using, which is exactly what exiting mid-turn used to do.
 *
 * What is left here is what this PROCESS holds: its link to the owner daemon
 * (which owns the MCP children) and the language servers, which no other
 * process owns on our behalf.
 */
export async function shutdownClient(): Promise<void> {
  closeMcp();
  await shutdownLsp();
}

/** Same work as {@link shutdownClient}, started early to overlap a teardown. */
let clientShutdownInFlight: Promise<void> | null = null;
export function beginClientShutdown(): Promise<void> {
  if (!clientShutdownInFlight)
    clientShutdownInFlight = shutdownClient().catch(() => {});
  return clientShutdownInFlight;
}

/** Test seam: drop the in-flight handle so suites start from a clean slate. */
export function resetShutdownForTests(): void {
  shutdownInFlight = null;
}

/**
 * Per-session teardown: the parts of shutdown that belong to ONE session.
 *
 * Plugin `onSessionEnd` hooks, the pty chain join + tmux kill, and the repl
 * scratchpad are all keyed by session id, so a long-lived owner daemon (one
 * process serving many sessions) must be able to run this for session A and
 * again later for session B. `shutdownTools` cannot: its `shutdownInFlight`
 * latch is for a one-shot process's exit path.
 *
 * Process-wide singletons (MCP pool/children, LSP) are deliberately NOT here —
 * they outlive any one session in the daemon, so only the exit wrapper closes
 * them.
 */
export async function sessionTeardown(sessionId: string): Promise<void> {
  const { fireSessionEnd } = await import("../plugins/load.ts");
  // plugin cleanup hooks first (the bundled pty plugin kills its tmux session
  // here), then the harness's own children
  await fireSessionEnd(sessionId, "exit");
  // pty calls in a step run chained; join the chain so a queued call cannot
  // re-spawn the tmux session after the kill below
  const { joinPtyChain } = await import("../plugins/bundled/pty.ts");
  await joinPtyChain().catch(() => {});
  await cleanupPty(ptySessionName(sessionId)); // belt and braces when no registry was ever built
  const { cleanupRepl } = await import("../plugins/bundled/repl.ts");
  cleanupRepl(sessionId); // drops the scratchpad AND any repl jobs still running under it
}

/** Cleanup live pty + MCP children + language servers when a session ends. */
export async function shutdownTools(sessionId: string): Promise<void> {
  if (shutdownInFlight) return shutdownInFlight;
  await sessionTeardown(sessionId);
  // the MCP children belong to the owner daemon: a window exiting must not
  // close what other windows are using, and the daemon's own idle timer reaps
  // them when nothing is left connected
  closeMcp(); // detached: hands the terminal back while children reap in the background
  // an idle tsserver holds a project's worth of memory; leaving one per fox-agent run
  // behind would accumulate across a day of sessions in the same shell
  await shutdownLsp();
}
