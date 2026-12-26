import { cutHead, cutTail } from "../core/text.ts";

/**
 * Presentation truncation for tool results.
 *
 * The store keeps a tool result WHOLE. Truncation is a *view* concern, applied
 * as an ordinary `replace` op (the same mechanism the `ctx` tool uses), so:
 *
 *   - `messages.content` is the ground truth and never loses a byte;
 *   - the model reads the truncated presentation, because `renderContext`
 *     renders the view;
 *   - `/undo` and a `restore` bring the original back without a migration;
 *   - the log stays INSERT-only, so replay is deterministic.
 *
 * Every op this module produces carries `version`, the policy that produced it.
 * Without it a replayed old session cannot distinguish "truncated by policy 1"
 * from "the tool really returned this", and a future policy change could not
 * tell what to re-derive. Bump `TRUNCATE_VERSION` whenever the shape of the
 * produced text changes, not when the budget changes (the budget is config, and
 * it rides in the op too).
 */

/** Bump when the TRUNCATED SHAPE changes (marker wording, head/tail split). */
export const TRUNCATE_VERSION = 1;

/**
 * Default presentation budget for one tool result, in chars.
 *
 * Sized well above `toolOutputCap` (30k): this is the DISPLAY budget for a
 * stored result, so it should be generous enough that ordinary output never
 * hits it, and only genuinely bulky results (a huge file dump, a 5MB build log)
 * get excerpted. The stored row is always whole regardless.
 */
export const DEFAULT_PRESENTATION_CAP = 60_000;

/**
 * Tools whose output is an audit trail or a task list, never bulky raw data.
 * Truncating them would destroy the record of what the agent did to its own
 * context, or hide open tasks — both are read deliberately, not skimmed.
 */
const NEVER_TRUNCATE = new Set(["ctx", "todo"]);

export interface Truncation {
  /** the presented text — what the view will show */
  text: string;
  /** chars removed from the middle */
  dropped: number;
  /** policy version that produced `text` */
  version: number;
}

/**
 * Head-and-tail truncation.
 *
 * Head AND tail, not tail-only: a tool result's head says what the call was
 * (the first lines of a file, the path a grep listed, the start of an error),
 * and its tail says how it ended. Keeping only one end loses half the context
 * the model needs to decide whether to page or re-run, and the original is
 * always one `ctx restore` away regardless.
 *
 * Returns null when the text fits — the caller appends no op at all, so a
 * session full of small results carries zero truncation ops.
 */
export function truncateToolResult(
  name: string,
  text: string,
  cap: number,
): Truncation | null {
  if (NEVER_TRUNCATE.has(name)) return null;
  // a non-positive cap means "no presentation cap"
  if (cap <= 0 || text.length <= cap) return null;

  // 60/40 head/tail: the head identifies the call and the tail holds the
  // conclusion, but a diff or a stack trace is mostly front-loaded, so the
  // head gets the larger share.
  const markerFor = (headLen: number, tailLen: number): string => {
    const dropped = text.length - headLen - tailLen;
    return (
      `\n\n… (${dropped} chars truncated for display: showing the first ${headLen} ` +
      `and last ${tailLen} of ${text.length}. The full result is stored — ` +
      `"ctx restore" brings it back, or re-run with a narrower request.)\n\n`
    );
  };

  // The marker is part of the budget, and its LENGTH depends on the numbers it
  // states (digit counts), so a fixed reserve was both too small (the marker is
  // ~190 chars, the old reserve 120) and unable to account for itself. Solve
  // head+tail = cap - marker.length by iteration; it settles in a pass or two.
  // A cap too small to hold the marker returns null: more marker than content
  // would make the truncation a net loss.
  let budget = cap;
  for (let i = 0; i < 8; i++) {
    const headLen = Math.floor(budget * 0.6);
    const tailLen = budget - headLen;
    const marker = markerFor(headLen, tailLen);
    const next = cap - marker.length;
    if (next <= 0) return null;
    if (next === budget) {
      return {
        text: cutHead(text, headLen) + marker + cutTail(text, tailLen),
        dropped: text.length - headLen - tailLen,
        version: TRUNCATE_VERSION,
      };
    }
    budget = next;
  }
  // The digit counts never settled; refuse rather than emit an over-cap excerpt.
  return null;
}

/**
 * Tail-only cap with a one-line marker — the TOOL-side counterpart to
 * `truncateToolResult`. A tool that streams or accumulates output bounds its
 * own result with this before returning; the head+tail presentation pass runs
 * afterwards in the turn loop. The marker is deliberately short: the model
 * needs "there was more" and where to look, not an essay.
/**
 * The "output too chatty" pre-cap: a tool that STREAMS output bounds memory
 * during the run with this. The marker says how much was dropped and why — it
 * is not reversible (the dropped text was never stored), so the wording says
 * "re-run with a narrower request", not "ctx restore".
 */
export function chattyCap(text: string, cap: number): string {
  if (cap <= 0 || text.length <= cap) return text;
  return `… (${text.length - cap} chars dropped, output too chatty — re-run with a narrower request)\n${text}`;
}

/**
 * Head+tail truncation is the ONLY presentation cap — applied by the turn loop
 * as a revertible `replace` view op after the whole result is stored. Tools no
 * longer cap their own output; they return everything (bounded by chattyCap
 * during streaming for memory), and the view shows the excerpt.
 */

/**
 * Resolve the effective presentation cap for one tool result.
 *
 * Config is the single source: `toolPresentationCap` (default 60000, 0 = no
 * cap) applies to every tool result; `toolOutputCap` (default 30000) is what a
 * TOOL may put in its result. The presentation cap must be at least the output
 * cap — capping the view below what the tool was allowed to produce would
 * re-truncate every ordinary result. The resolved value is
 * `max(presentationCap, toolOutputCap)`.
 */
export function resolvePresentationCap(cfg: {
  toolPresentationCap?: number;
  toolOutputCap?: number;
}): number {
  const pres = cfg.toolPresentationCap ?? DEFAULT_PRESENTATION_CAP;
  const out = cfg.toolOutputCap ?? 30_000;
  return pres <= 0 ? 0 : Math.max(pres, out);
}
