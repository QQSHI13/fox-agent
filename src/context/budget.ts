import { lookupModel, type ModelInfo } from "../providers/models.ts";
import { lastPromptTokens } from "../store/db.ts";
import {
  projectView,
  parseToolCalls,
  viewCursor,
  viewExtendable,
  viewPairing,
  type ViewNode,
  type ViewPrefix,
} from "./view.ts";
import { nodeTokenEstimate } from "./render.ts";

export function modelBudget(model: string): ModelInfo {
  return lookupModel(model);
}

/**
 * True when a node renders to nothing and so costs nothing to send: a deleted
 * node, or an assistant whose text is empty AND every tool call it carried is
 * hidden (a "kept" call is one whose tool result is still visible). This is
 * the renderer's own rule (renderNode's early `return base`), lifted out so
 * the budget estimate and the renderer agree on what is actually on the wire —
 * one definition, not a second hand-rolled heuristic.
 */
export function nodeRendersToNothing(
  n: ViewNode,
  visibleToolIds: Set<string>,
): boolean {
  if (n.deleted) return true;
  if (n.msg.role !== "assistant") return false;
  const text = n.content;
  const kept = n.msg.tool_calls
    ? parseToolCalls(n.msg).filter((c) => visibleToolIds.has(c.id))
    : [];
  return !text && kept.length === 0;
}

/**
 * Per-session memo of the whole-view estimate.
 *
 * The estimate is a fold over the visible nodes in order, so it is EXTENDABLE:
 * a turn step appends a row, and only the new tail has to be counted. Keyed on
 * the view cursors (`opSeq`/`stateRev`) plus the length already folded, so a
 * step that appends costs its own new rows and an unchanged view costs a lookup
 * (see `viewExtendable` for the soundness conditions).
 *
 * That cheap repeat is what the status bar needs: its repaint asks for this on
 * every streamed token AND on the spinner's 140 ms tick.
 *
 * A miss is always safe: the worst case is recomputing from the view. Bounded
 * like the projections it mirrors — an unvisited session's entry is dead weight,
 * and dropping it costs one recompute, never a wrong number.
 */
interface EstimateEntry extends ViewPrefix {
  total: number;
}
const viewEstimates = new Map<string, EstimateEntry>();
const MAX_VIEW_ESTIMATES = 8;

/** Test hook: drop the estimate memo (a miss is always a safe recompute). */
export function dropViewEstimateCache(sessionId?: string): void {
  if (sessionId) viewEstimates.delete(sessionId);
  else viewEstimates.clear();
}

/**
 * The estimate half of {@link sessionContextTokens}: the sum of what the
 * current visible view renders, ignoring the provider's last report. A node's
 * cost is counted only if it actually renders (see nodeRendersToNothing — the
 * same rule the renderer uses, so the estimate and what is really sent cannot
 * drift apart). This is the number that MOVES the instant a compaction op lands
 * (the report lags until the next provider call), so the compactor uses it both
 * to decide how much to cut and to verify the cut worked.
 */
export function estimateViewTokens(sessionId: string): number {
  // Project FIRST: a resident projection's cached stamp does not move when rows
  // land, it moves when they are replayed. Reading the cursors before this
  // would serve a total for history the view has not consumed yet.
  const view = projectView(sessionId);
  const cur = viewCursor(sessionId);
  const { toolIds, paired } = viewPairing(sessionId);
  const prev = viewEstimates.get(sessionId);

  if (prev && viewExtendable(sessionId, prev)) {
    let total = prev.total;
    // resume the fold at the first node the memo has not counted
    for (let i = prev.nodesLen; i < view.length; i++) {
      const n = view[i]!;
      if (nodeRendersToNothing(n, toolIds)) continue;
      total += nodeTokenEstimate(n);
    }
    prev.total = total;
    prev.nodesLen = view.length;
    prev.lastNode = view[view.length - 1];
    prev.opSeq = cur.opSeq;
    prev.stateRev = cur.stateRev;
    prev.toolIdsSize = toolIds.size;
    viewEstimates.delete(sessionId);
    viewEstimates.set(sessionId, prev); // LRU: keep the live session resident
    return total;
  }

  let estimated = 0;
  for (const n of view) {
    if (nodeRendersToNothing(n, toolIds)) continue;
    estimated += nodeTokenEstimate(n);
  }
  void paired;
  viewEstimates.delete(sessionId);
  viewEstimates.set(sessionId, {
    total: estimated,
    nodesLen: view.length,
    lastNode: view[view.length - 1],
    opSeq: cur.opSeq,
    stateRev: cur.stateRev,
    toolIdsSize: toolIds.size,
  });
  while (viewEstimates.size > MAX_VIEW_ESTIMATES) {
    const oldest = viewEstimates.keys().next().value;
    if (oldest === undefined) break;
    viewEstimates.delete(oldest);
  }
  return estimated;
}

/**
 * Current context size: the larger of the provider's last report and the
 * estimate of the whole visible history. The report alone under-reads whenever
 * the endpoint tokenizes loosely (probed on kimi-for-coding: ~1 token/word, ~25%
 * under chars/4) and lags the live window; the estimate alone misses
 * system-prompt/tool-schema overhead the report captures. `max` tracks the
 * window better than either — and never double-counts, since both are totals of
 * the same history.
 */
export function sessionContextTokens(sessionId: string): number {
  const measured = lastPromptTokens(sessionId);
  return Math.max(measured, estimateViewTokens(sessionId));
}

/**
 * When the harness intervenes, as a fraction of the model's context window.
 *
 * There is no automatic compaction any more: the agent owns its own window via
 * `ctx`, and a host that silently summarizes behind its back both destroys
 * information the agent was still using and spends an LLM call it never asked
 * for. What the harness keeps is the two things only it can do — TELL the agent
 * (it cannot see the provider's own numbers) and, at the limit, TAKE AWAY the
 * tools that would make the window worse.
 */
export interface BudgetThresholds {
  /** at/above this fraction the runtime header tells the agent to compact */
  warnAt: number;
  /** at/above this fraction only `ctx` may be called */
  ctxOnlyAt: number;
}

/**
 * Which intervention the window calls for.
 *
 * `none` — nothing; `warn` — say so, agent still has every tool; `ctxOnly` —
 * the window is nearly full, so only `ctx` is callable: it is the one tool that
 * makes the problem smaller, and leaving the others reachable is how a session
 * digs past the limit while "looking for" something to trim.
 *
 * Ordered from the strictest down: `ctxOnlyAt` is checked first so a config
 * that sets it below `warnAt` still degrades to the safe state rather than
 * reporting a warning that implies tools are available.
 */
export type BudgetStage = "none" | "warn" | "ctxOnly";

export function budgetStage(ratio: number, t: BudgetThresholds): BudgetStage {
  if (ratio >= t.ctxOnlyAt) return "ctxOnly";
  if (ratio >= t.warnAt) return "warn";
  return "none";
}

export interface BudgetCheck {
  /** prompt size from the provider's own report, or the estimate before the first call */
  reported: number;
  /** the window this is measured against */
  limit: number;
  /** reported / limit */
  ratio: number;
  stage: BudgetStage;
  thresholds: BudgetThresholds;
}

/**
 * How full the context window is.
 *
 * `reported` comes from `lastPromptTokens` — the number the API actually billed
 * for the previous call, which includes the system prompt, tool schemas and
 * message framing that a chars/4 estimate had to fudge. Before the first call
 * there is no report and the window is definitionally empty.
 *
 * Prefer passing `reportedPrecomputed`: the turn loop already measures this
 * once per step, and re-walking the view here would compute the same number
 * twice.
 */
export function checkBudget(
  sessionId: string,
  model: string,
  thresholds: BudgetThresholds,
  reportedPrecomputed?: number,
): BudgetCheck {
  const info = modelBudget(model);
  const reported = reportedPrecomputed ?? sessionContextTokens(sessionId);
  const ratio = info.contextWindow > 0 ? reported / info.contextWindow : 0;
  return {
    reported,
    limit: info.contextWindow,
    ratio,
    stage: budgetStage(ratio, thresholds),
    thresholds,
  };
}
