/**
 * Delegation: a subagent is a real agent reached over a real protocol.
 *
 * A subagent used to be an in-process child session with a deliberately reduced
 * tool registry. It is now a separate agent — by default another `fox --acp`
 * child with the *full* registry, and optionally any agent the user named in
 * `fox-agent.toml` under `[agents.<name>]`. Each entry's `command` spawns a
 * child and speaks ACP. There is no second code path left for "subagent":
 * a child is a real session in a real process, reached through the same
 * protocol external tools use, so anything fox-agent can do for a user it can
 * do for its parent.
 *
 * The visible upgrade on ACP: the child's updates stream into the parent's
 * event stream as they happen, so the TUI shows the subagent's tool calls live
 * instead of nothing until it finishes.
 */
import { kvGet, kvSet } from "../../store/db.ts";
import { selfCommand } from "../../core/selfexec.ts";
import type { ToolDef } from "../../providers/types.ts";
import type { ExternalAgentConfig } from "../../core/config.ts";
import type { ToolContext, ToolResult } from "../../core/tool.ts";
import { fail, ok } from "../../core/tool.ts";

/**
 * How deep delegation may nest.
 *
 * The child is a full fox-agent with `task` in its registry, so without a cap a
 * subagent can spawn a subagent forever — each one a real process burning real
 * requests. The depth travels in the child's environment rather than a closure,
 * because a closure cannot cross a process boundary.
 */
const MAX_DEPTH = 3;
const DEPTH_ENV = "FOX_AGENT_DELEGATION_DEPTH";
const MAX_TASK_RESULT = 50_000;

/**
 * Bound a subagent's report before it enters the parent's context.
 *
 * MAX_TASK_RESULT existed but was never applied, so a chatty subagent's whole
 * transcript came back and cost the parent its context window. Keep the tail
 * (a report usually ends with its conclusion) and say it was cut.
 */
function capTaskResult(text: string): string {
  if (text.length <= MAX_TASK_RESULT) return text;
  return `… (report truncated: showing the last ${MAX_TASK_RESULT} of ${text.length} chars)\n${text.slice(-MAX_TASK_RESULT)}`;
}

export const taskDef: ToolDef = {
  name: "task",
  description:
    "Delegate a self-contained subtask to a subagent: a separate agent with its own context window and session — a spawned child process spoken to over ACP. It has the same full tool access you do and cannot see this conversation, so give it complete standalone instructions. Returns its final report and its session id; pass that id back as `session` to ask that same subagent a follow-up. For background subagents and polling, use the repl tool's `jobs` API.",
  parameters: {
    type: "object",
    properties: {
      description: {
        type: "string",
        description: "One-line label shown in the UI",
      },
      prompt: {
        type: "string",
        description: "Complete, standalone instructions for the subagent",
      },
      agent: {
        type: "string",
        description:
          'Which agent to delegate to: "default" (another fox-agent) or a name configured in fox-agent.toml [agents.*] (an ACP command)',
      },
      session: {
        type: "string",
        description:
          "Session id from a previous `task` result, to continue that subagent instead of starting a fresh one",
      },
    },
    required: [],
  },
};

/**
 * The ACP form of `selfCommand()`: same probing, with the protocol flag added.
 */
export function selfAgent(): ExternalAgentConfig {
  const { command, args } = selfCommand();
  return { command, args: [...args, "--acp"] };
}

function resolveAgent(
  name: string | undefined,
  agents: Record<string, ExternalAgentConfig>,
): ExternalAgentConfig | string {
  if (!name || name === "default") return selfAgent();
  const hit = agents[name];
  if (hit) return hit;
  const known = ["default", ...Object.keys(agents)].join(", ");
  return `error: unknown agent "${name}" — configure it in fox-agent.toml under [agents.${name}], or use one of: ${known}`;
}

export async function taskRun(
  args: {
    description?: string;
    prompt?: string;
    agent?: string;
    session?: string;
  },
  ctx: ToolContext,
): Promise<ToolResult> {
  if (!args.prompt?.trim()) return fail("error: task needs prompt");
  if (!args.description?.trim()) return fail("error: task needs description");

  return executeTask(args, ctx);
}

export async function executeTask(
  args: {
    description?: string;
    prompt?: string;
    agent?: string;
    session?: string;
  },
  ctx: ToolContext,
): Promise<ToolResult> {
  const depth = Number(process.env[DEPTH_ENV] ?? 0) || 0;
  if (depth >= MAX_DEPTH)
    return fail(
      `error: delegation depth limit (${MAX_DEPTH}) reached — do this subtask yourself`,
    );

  const spec = resolveAgent(args.agent, ctx.agents ?? {});
  if (typeof spec === "string") return fail(spec);

  const children = kvGet<string[]>(ctx.sessionId, "children") ?? [];
  const label = args.description!.trim();

  // Resuming is capability-checked against the children THIS session spawned.
  // Without the check `session` would be a model-chosen handle on any session
  // in the agent home — including the user's own foreground conversations,
  // which a subagent has no business reading or appending to. The ledger is
  // written by the `kvSet` below, so the set of legitimate ids is exactly the
  // set of children and nothing else.
  const resumeId = args.session?.trim() || undefined;
  if (resumeId && !children.includes(resumeId)) {
    return fail(
      `error: session "${resumeId}" was not spawned by this session — pass one of the ids this session's \`task\` calls reported ` +
        (children.length
          ? `(${children.join(", ")})`
          : "(it has spawned none yet)"),
    );
  }

  try {
    // ACP: spawn a child process and stream its tool activity into the parent's
    // stream as it happens. Lazy-imported so the ACP SDK stays off TUI startup.
    if (!spec.command)
      return fail(
        `error: agent "${args.agent ?? "default"}" has neither command nor url — fix fox-agent.toml [agents.${args.agent}]`,
      );
    const { runAcpAgent } = await import("../../acp/client.ts");
    // ACP sends the tool's name on `tool_call` and only the id on
    // `tool_call_update`, so the name has to be remembered across the two. Without
    // this the parent's UI reports raw call ids ("c1") for the child's work.
    const names = new Map<string, string>();
    const res = await runAcpAgent({
      command: spec.command,
      args: spec.args,
      cwd: ctx.cwd,
      prompt: args.prompt!,
      signal: ctx.signal,
      sessionId: resumeId,
      env: {
        ...spec.env,
        [DEPTH_ENV]: String(depth + 1),
        // A child is a fresh fox process: without these it resolves the global
        // config default and runs a different model/provider than the parent
        // (a /model switch or per-session override never reaches it).
        ...(ctx.providerCfg?.model
          ? { FOX_AGENT_MODEL: ctx.providerCfg.model }
          : {}),
        ...(ctx.providerCfg?.label
          ? { FOX_AGENT_PROVIDER: ctx.providerCfg.label }
          : ctx.providerCfg?.provider
            ? { FOX_AGENT_PROVIDER: ctx.providerCfg.provider }
            : {}),
      },
      // Forward the child's tool activity into the parent's stream so its work is
      // visible while it happens. Text is deliberately not forwarded: it is this
      // tool's return value, and echoing it live would report it twice.
      onUpdate: ctx.emit
        ? (u) => {
            if (u.sessionUpdate === "tool_call") {
              const name = u.name ?? u.title;
              names.set(u.toolCallId, name);
              ctx.emit?.({
                type: "child_tool",
                session: label,
                name,
                done: false,
                ok: true,
              });
            } else if (
              u.sessionUpdate === "tool_call_update" &&
              (u.status === "completed" || u.status === "failed")
            ) {
              ctx.emit?.({
                type: "child_tool",
                session: label,
                name: names.get(u.toolCallId) ?? u.title ?? u.toolCallId,
                done: true,
                ok: u.status === "completed",
              });
            }
          }
        : undefined,
    });

    // A resume re-uses the id, so appending again would grow the ledger once per
    // follow-up. Re-read the ledger at write time: two `task` calls in one step
    // run concurrently (Promise.all in the turn loop), and writing back the
    // pre-await snapshot dropped the other call's child id.
    const latest = kvGet<string[]>(ctx.sessionId, "children") ?? children;
    if (!latest.includes(res.sessionId))
      kvSet(ctx.sessionId, "children", [...latest, res.sessionId]);

    if (res.stopReason === "cancelled")
      return fail(
        `error: subagent cancelled${res.text ? `\n\n${res.text}` : ""}`,
      );
    const text = res.text.trim();
    return ok(
      text
        ? `${capTaskResult(text)}\n\n[subagent session ${res.sessionId}]`
        : `[subagent ${res.sessionId} finished without a final message]`,
    );
  } catch (e) {
    return fail(`error: subagent failed: ${(e as Error).message}`);
  }
}
