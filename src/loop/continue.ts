/**
 * Where a session's log ends, and what `/continue` should do about it.
 *
 * A continuation is a turn with NO user message: the loop skips appending a
 * user row and hangs its first step off an already-landed message
 * (`TurnOptions.continuationParentId`), so the model sees the history as it
 * stands and carries on. That is the whole mechanism; this module only decides
 * where the log ends and whether the tail needs anything before it can be
 * continued.
 *
 * Two tails need more than a bare continuation:
 *
 * - A model can stop after a think block without answering: the step appended
 *   the reasoning and then an empty assistant row (no text, no tool calls).
 *   That empty row renders to nothing and tells the model nothing, so it is
 *   dropped — a view op, undoable by `/undo` — and the reasoning rides back as
 *   the request's trailing assistant prefill (`TurnOptions.prefill`). That is
 *   what "continue the thinking" means here: a think row is storage-only (never
 *   sent), so without the prefill the call would start the same thought over
 *   instead of picking up where it stopped.
 * - A turn that stopped after a tool call needs nothing special: the result
 *   already landed, so the continuation is a fresh step that answers it.
 */
import { parseToolCalls, projectView, type ViewNode } from "../context/view.ts";

/** What a continuation turn needs to know: where to hang off, and any prefill. */
export interface ContinuationStart {
  /** the landed message id the next step chain hangs off (never a new user row) */
  parentId: string;
  /** reasoning to hand back as the request's assistant prefill (ephemeral) */
  prefill?: string;
}

/** What `/continue` found at the session's tail. */
export interface ContinuationPlan extends ContinuationStart {
  /** empty assistant rows to hide before continuing (seqs) */
  drop: number[];
  /** one line for the command's output */
  summary: string;
}

/** An assistant row that says nothing: no text and no tool calls. */
function blankAssistant(n: ViewNode): boolean {
  return (
    n.msg.role === "assistant" &&
    !n.content.trim() &&
    parseToolCalls(n.msg).length === 0
  );
}

export function planContinue(sessionId: string): ContinuationPlan | null {
  const nodes = projectView(sessionId).filter((n) => !n.deleted);
  if (!nodes.length) return null;

  // Walk back over the tail: blank assistant rows are dropped and the nearest
  // think block is remembered as the prefill source. The chain parent is the
  // last row the provider actually saw — a user message, a reply or a tool
  // result; think/system rows are storage-only and cannot be one.
  const drop: number[] = [];
  let think: ViewNode | undefined;
  let real: ViewNode | undefined;
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i]!;
    if (blankAssistant(n)) {
      drop.push(n.msg.seq);
      continue;
    }
    if (n.msg.role === "think") {
      think ??= n.content.trim() ? n : undefined;
      continue;
    }
    if (n.msg.role === "system") continue;
    real = n;
    break;
  }
  drop.sort((a, b) => a - b); // seq order for the summary line
  // A session of storage-only rows (a lone think) still has a real row to hang
  // off; nothing at all is the only "nothing to continue".
  const parent =
    real ??
    nodes.findLast((n) => !drop.includes(n.msg.seq)) ??
    undefined;
  if (!parent && !think) return null;

  const prefill = think?.content;
  const where = prefill
    ? `the thinking at [${think!.msg.seq}]`
    : parent && parent.msg.role === "tool"
      ? `the tool result at [${parent.msg.seq}]`
      : parent && parent.msg.role === "assistant"
        ? `the reply at [${parent.msg.seq}]`
        : `the message at [${parent!.msg.seq}]`;
  const dropped = drop.length
    ? `, dropped the empty reply${drop.length > 1 ? "s" : ""} [${drop.join(", ")}]`
    : "";

  return {
    // when the tail is only reasoning, the think row is the landed row the
    // reply answers
    parentId: (parent ?? think!).msg.id,
    drop,
    ...(prefill ? { prefill } : {}),
    summary: `continuing from ${where}${dropped} — no user message`,
  };
}
