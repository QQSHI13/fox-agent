/**
 * The built-in tools that ship AS plugins. Same `FoxPlugin` shape a third-party
 * module exports, loaded through the same merge path in `buildRegistry`, so:
 *
 *   - a user plugin can shadow one of these by name (later registration wins,
 *     with a warning) exactly the way it shadows any other tool;
 *   - `disabledPlugins = ["pty"]` turns one off without touching code;
 *   - the pty plugin demonstrates the lifecycle seam: its tmux session is
 *     released from `onSessionEnd`, not from a special case in the harness.
 *   - the repl plugin demonstrates the same seam for lighter state: its
 *     per-session scratchpad is dropped from `onSessionEnd`.
 */
import type { FoxPlugin } from "./types.ts";
import { ptyDef, drivePty, cleanupPty, ptySessionName } from "./bundled/pty.ts";
import { todoDef, todoRun } from "./bundled/todo.ts";
import { fetchDef, fetchRun } from "./bundled/fetch.ts";
import { replDef, replRun, cleanupRepl } from "./bundled/repl.ts";
import { questionPlugin } from "./bundled/question.ts";
import { lspPlugin } from "./bundled/lsp.ts";
import { taskDef, taskRun } from "./bundled/task.ts";
import costPlugin, { costSegment } from "./bundled/cost.ts";
import { compactionPlugin } from "./bundled/compaction.ts";
import { restartPlugin } from "./bundled/restart.ts";

const ptyPlugin: FoxPlugin = {
  name: "bundled:pty",
  tools: [{ def: ptyDef, run: drivePty }],
  hooks: {
    // tmux sessions outlive the fox-agent turn that made them; the hook is what
    // ties their lifetime to the session's, on exit AND on session switch
    onSessionEnd: (c) => cleanupPty(ptySessionName(c.sessionId)),
  },
};

const todoPlugin: FoxPlugin = {
  name: "bundled:todo",
  tools: [{ def: todoDef, run: todoRun }],
};
const fetchPlugin: FoxPlugin = {
  name: "bundled:fetch",
  tools: [{ def: fetchDef, run: fetchRun }],
};

const replPlugin: FoxPlugin = {
  name: "bundled:repl",
  tools: [{ def: replDef, run: replRun }],
  hooks: {
    // the scratchpad is per-session memory; drop it with the session
    onSessionEnd: (c) => cleanupRepl(c.sessionId),
  },
};

const taskPlugin: FoxPlugin = {
  name: "bundled:task",
  tools: [{ def: taskDef, run: taskRun }],
  // No onSessionEnd hook: task is foreground-only now, so there are no detached
  // subagents to reap. Background delegation lives in the repl tool's jobs API.
};

/** All bundled plugins. Order matters only for shadowing: user plugins load after. */
export function bundledPlugins(): FoxPlugin[] {
  return [
    ptyPlugin,
    todoPlugin,
    fetchPlugin,
    replPlugin,
    taskPlugin,
    questionPlugin,
    lspPlugin,
    costPlugin,
    compactionPlugin,
    restartPlugin,
  ];
}

/**
 * The cost plugin's TUI segment. Lives beside the plugin (not inside it)
 * because plugin statusSegments resolve without session context; the TUI
 * calls this per frame with the active session. `disabledPlugins` keeps it
 * consistent: disabling bundled:cost removes the tally everywhere.
 */
export { costSegment };

/**
 * Does a disabledPlugins entry name this bundled plugin? Accepts "pty" and
 * "bundled:pty" alike — the prefix is our namespacing, not the user's problem.
 */
export function bundledDisabled(name: string, disabled: string[]): boolean {
  const short = name.replace(/^bundled:/, "");
  return disabled.some((d) => d === name || d === short);
}
