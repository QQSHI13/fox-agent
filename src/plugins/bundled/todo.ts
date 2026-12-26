import { kvGet, kvSet } from "../../store/db.ts";
import type { ToolDef } from "../../providers/types.ts";
import type { ToolContext, ToolResult } from "../../core/tool.ts";
import { fail, ok } from "../../core/tool.ts";

export interface TodoItem {
  content: string;
  status: "pending" | "in_progress" | "done";
}

export const todoDef: ToolDef = {
  name: "todo",
  description:
    "Maintain your task list for the current session. Replaces the whole list each call. Current list is shown in your runtime header every step.",
  parameters: {
    type: "object",
    properties: {
      todos: {
        type: "array",
        items: {
          type: "object",
          properties: {
            content: { type: "string" },
            status: {
              type: "string",
              enum: ["pending", "in_progress", "done"],
            },
          },
          required: ["content", "status"],
        },
      },
    },
    required: ["todos"],
  },
};

// ASCII markers (AGENTS.md convention — ballot-box glyphs like ☑ render as
// emoji on some terminals), and [x]/[~]/[ ] matches the markdown task-list
// syntax the tool result is rendered with.
const ICON = { pending: "[ ]", in_progress: "[~]", done: "[x]" };

/**
 * Plain rendering — model-facing (runtime header, sent at the message tail).
 *
 * ONLY unfinished work is listed. The header is re-sent on EVERY step, so a
 * completed item is pure cost: the agent already knows it finished it, and it
 * crowds out the one open item that still matters. A run of finished items
 * collapses to a count.
 *
 * Measured on a real session: 11 completed todos were 115 of the 206 tokens in
 * the tail, re-billed on every step of the turn.
 */
export function renderTodos(todos: TodoItem[] | null): string {
  if (!todos?.length) return "";
  const open = todos.filter((t) => t.status !== "done");
  const done = todos.length - open.length;
  // Everything finished: one short line, not N lines of history. The agent can
  // re-read the list with the todo tool if it wants the detail.
  if (!open.length) return `all ${done} done — nothing in progress`;
  const lines = open.map((t) => `${ICON[t.status] ?? "[ ]"} ${t.content}`);
  if (done) lines.push(`(${done} done)`);
  return lines.join("\n");
}

/**
 * GFM task-list markdown — display-facing. The TUI renders `[x]` as a
 * settled ✔, `[~]` as an in-flight ▸ with bold text, `[ ]` as an open ☐.
 */
const MD_MARK = { pending: "[ ]", in_progress: "[~]", done: "[x]" };

export function renderTodosMd(todos: TodoItem[] | null): string {
  if (!todos?.length) return "";
  return todos
    .map((t) => `- ${MD_MARK[t.status] ?? "[ ]"} ${t.content}`)
    .join("\n");
}

export async function todoRun(
  args: { todos?: TodoItem[] },
  ctx: ToolContext,
): Promise<ToolResult> {
  const todos = args.todos;
  if (!Array.isArray(todos)) return fail("error: todos must be an array");
  for (const t of todos) {
    if (typeof t.content !== "string" || !t.content.trim())
      return fail("error: every todo needs non-empty content");
    if (!["pending", "in_progress", "done"].includes(t.status))
      return fail(`error: bad status ${t.status}`);
  }
  kvSet(ctx.sessionId, "todos", todos);
  // Just the acknowledgement: the list is already in this tool CALL's args, and
  // it is echoed back in the runtime header every step. Re-printing it here
  // spent a turn's worth of context restating what the agent just wrote.
  return ok("updated");
}

export function getTodos(sessionId: string): TodoItem[] | null {
  return kvGet<TodoItem[]>(sessionId, "todos");
}
