/**
 * Automatic context compaction.
 *
 * The `ctx` tool is surgical — hide one node, rewrite one message — so an agent
 * left to compact its own window with it trims at the margins (often <1%) and
 * then thrashes against the ctx-only rail. Bulk reduction needs a summarizer:
 * when the window fills, a SEPARATE LLM call condenses the older turns into one
 * note, the way jcode/opencode compact.
 *
 * The fox-agent twist: it is implemented as REVERSIBLE view ops over the
 * append-only log. The summary replaces one old node and hides the rest, so the
 * originals stay in storage — `/undo` or `ctx restore` brings them back, and the
 * compaction itself is a single undo step (it routes through `applyViewOps`).
 * jcode's compaction is destructive (it drops the prefix); this one never
 * destroys anything.
 */
import { projectView, visibleNodes, type ViewNode } from "./view.ts";
import { estimateViewTokens } from "./budget.ts";
import { applyViewOps, type ViewOp } from "../store/db.ts";
import type { ChatFn, ChatMessage, ProviderConfig } from "../providers/types.ts";

/** Stamped on the summary/truncation replace ops so replay can tell a derived
 *  compaction from a deliberate `ctx` edit (see ReplaceOp.version). */
export const COMPACTION_VERSION = 1;

export interface CompactionPolicy {
  enabled: boolean;
  /** fraction of the window at/above which reactive compaction runs */
  reactiveAt: number;
  /** fraction at/above which hard compaction runs (keeps fewer, then truncates) */
  hardAt: number;
  /** recent turns kept verbatim by reactive compaction */
  keepTurns: number;
  /** floor for hard compaction */
  keepTurnsHard: number;
  /** cap on one tool result included in the summary prompt */
  summaryToolChars: number;
  /** chars a tool result is truncated to during emergency truncation */
  emergencyToolChars: number;
  /** model for the summary call; defaults to the session model */
  summaryModel?: string;
}

export const DEFAULT_COMPACTION: CompactionPolicy = {
  enabled: true,
  reactiveAt: 0.8,
  hardAt: 0.9,
  keepTurns: 10,
  keepTurnsHard: 2,
  summaryToolChars: 500,
  emergencyToolChars: 4000,
};

export interface CompactionOutcome {
  compacted: boolean;
  stage: "none" | "reactive" | "hard";
  /** turns folded into the summary (0 if only emergency truncation ran) */
  turns: number;
  beforeTokens: number;
  afterTokens: number;
  /** machine-readable cause when nothing was compacted, so a caller can react */
  code?: "disabled" | "under-threshold" | "not-enough-turns" | "no-anchor" | "summary-failed";
  /** Why nothing happened, when it didn't (for logs/telemetry). */
  reason?: string;
}

const NONE: CompactionOutcome = { compacted: false, stage: "none", turns: 0, beforeTokens: 0, afterTokens: 0 };

/** Indices where a turn begins — a turn starts at each user message. */
function turnStartIndices(nodes: ViewNode[]): number[] {
  const starts: number[] = [];
  for (let i = 0; i < nodes.length; i++) if (nodes[i].msg.role === "user") starts.push(i);
  return starts;
}

/** Role-tagged serialization for the summary prompt: tool results capped, media noted. */
function serializeForSummary(nodes: ViewNode[], toolChars: number): string {
  const lines: string[] = [];
  for (const n of nodes) {
    let body = n.content ?? "";
    if (n.msg.role === "tool" && body.length > toolChars) body = `${body.slice(0, toolChars)} …[truncated]`;
    if (n.msg.media?.length) body += `${body ? " " : ""}[${n.msg.media.length} attachment(s)]`;
    if (!body && n.msg.tool_calls) body = "(called tools)";
    lines.push(`[${n.msg.seq}] ${n.msg.role}: ${body}`);
  }
  return lines.join("\n");
}

function buildSummaryPrompt(serialized: string): string {
  return [
    "You are compacting the earlier part of a coding-agent session to free context. " +
      "Summarize the turns below into a terse brief with EXACTLY these sections:",
    "## Context — the goal and the key constraints",
    "## What we did — actions taken, files touched, decisions made",
    "## Current state — where things stand right now",
    "## User preferences — stated preferences and corrections",
    "Preserve the specifics needed to continue (paths, symbols, exact error text, decisions). " +
      "Drop chit-chat and raw tool output. Invent nothing that is not below.",
    "",
    "--- earlier turns ---",
    serialized,
  ].join("\n");
}

/** One LLM round-trip to condense `nodes`. Returns "" on any failure (never throws). */
async function summarize(
  policy: CompactionPolicy,
  cfg: ProviderConfig,
  chat: ChatFn,
  nodes: ViewNode[],
  signal?: AbortSignal,
): Promise<string> {
  const messages: ChatMessage[] = [{ role: "user", content: buildSummaryPrompt(serializeForSummary(nodes, policy.summaryToolChars)) }];
  const summaryCfg = policy.summaryModel ? { ...cfg, model: policy.summaryModel } : cfg;
  let text = "";
  try {
    for await (const ev of chat(summaryCfg, messages, [], signal)) {
      if (ev.type === "text") text += ev.delta;
      else if (ev.type === "done") break;
    }
  } catch {
    return "";
  }
  return text.trim();
}

/**
 * Fold everything older than the last `keepTurns` turns into one summary node.
 *
 * The cutoff is a user-message boundary, so no tool call/result pair is split:
 * the kept suffix begins at a user message and every exchange before it is whole.
 * The summary lands on the first USER node of the old set (clean, carries no
 * tool_calls); every other old node is hidden. Both are one reversible batch.
 */
async function compactOnce(
  sessionId: string,
  policy: CompactionPolicy,
  cfg: ProviderConfig,
  chat: ChatFn,
  keepTurns: number,
  signal?: AbortSignal,
): Promise<{ turns: number; code?: "not-enough-turns" | "no-anchor" | "summary-failed"; reason?: string }> {
  const vis = visibleNodes(projectView(sessionId));
  const starts = turnStartIndices(vis);
  if (starts.length <= keepTurns)
    return { turns: 0, code: "not-enough-turns", reason: `only ${starts.length} turn(s) — nothing older than the last ${keepTurns} to fold` };
  const cutoffIdx = starts[starts.length - keepTurns];
  const old = vis.slice(0, cutoffIdx);
  const summaryNode = old.find((n) => n.msg.role === "user");
  if (!summaryNode) return { turns: 0, code: "no-anchor", reason: "no user turn to anchor the summary on" };
  const summary = await summarize(policy, cfg, chat, old, signal);
  // Summary failed: leave the window alone this round, but SAY so — a silent
  // no-op here reads as "nothing to compact" when the real problem is the call.
  if (!summary) return { turns: 0, code: "summary-failed", reason: "the summary call returned nothing (provider error or empty reply)" };
  const foldedTurns = starts.length - keepTurns;
  const content = `## Earlier context (compacted ${foldedTurns} turn(s))\n\n${summary}`;
  const otherIds = old.filter((n) => n.msg.seq !== summaryNode.msg.seq).map((n) => n.msg.seq);
  const ops: ViewOp[] = [{ kind: "replace", id: summaryNode.msg.seq, content, version: COMPACTION_VERSION }];
  if (otherIds.length) ops.push({ kind: "delete", ids: otherIds, summary: "compacted into the summary above" });
  applyViewOps(sessionId, ops, `compact ${foldedTurns} turn(s)`);
  return { turns: foldedTurns };
}

/** Truncate oversized tool results still in the kept window (last-resort). Returns count. */
function emergencyTruncate(sessionId: string, cap: number): number {
  const vis = visibleNodes(projectView(sessionId));
  const ops: ViewOp[] = [];
  for (const n of vis) {
    if (n.msg.role !== "tool") continue;
    const c = n.content ?? "";
    if (c.length <= cap) continue;
    const head = Math.floor(cap / 2);
    const tail = Math.floor(cap / 4);
    ops.push({
      kind: "replace",
      id: n.msg.seq,
      content: `${c.slice(0, head)}\n…[truncated ${c.length - head - tail} chars]…\n${c.slice(c.length - tail)}`,
      version: COMPACTION_VERSION,
    });
  }
  if (ops.length) applyViewOps(sessionId, ops, `truncate ${ops.length} large result(s)`);
  return ops.length;
}

/**
 * Compact the session if the view is at/above the reactive threshold. Reactive
 * keeps `keepTurns` turns; hard (at/above `hardAt`) folds to the floor and then
 * emergency-truncates if the window is still over. Decisions and verification
 * use the live view estimate (not the provider report, which lags a compaction).
 */
export async function maybeCompact(opts: {
  sessionId: string;
  cfg: ProviderConfig;
  chat: ChatFn;
  policy: CompactionPolicy;
  contextWindow: number;
  signal?: AbortSignal;
}): Promise<CompactionOutcome> {
  const { sessionId, cfg, chat, policy, contextWindow, signal } = opts;
  if (!policy.enabled || contextWindow <= 0) return { ...NONE, code: "disabled", reason: "disabled" };
  const before = estimateViewTokens(sessionId);
  const ratio = before / contextWindow;
  if (ratio < policy.reactiveAt) return { ...NONE, beforeTokens: before, afterTokens: before, code: "under-threshold", reason: "under threshold" };

  const hard = ratio >= policy.hardAt;
  let turns = 0;
  let truncated = 0;
  let fold: { turns: number; code?: "not-enough-turns" | "no-anchor" | "summary-failed"; reason?: string } = { turns: 0 };
  if (hard) {
    fold = await compactOnce(sessionId, policy, cfg, chat, policy.keepTurnsHard, signal);
    turns += fold.turns;
    if (estimateViewTokens(sessionId) / contextWindow >= policy.hardAt) truncated = emergencyTruncate(sessionId, policy.emergencyToolChars);
  } else {
    fold = await compactOnce(sessionId, policy, cfg, chat, policy.keepTurns, signal);
    turns += fold.turns;
  }
  const after = estimateViewTokens(sessionId);
  if (turns === 0 && truncated === 0)
    return { ...NONE, beforeTokens: before, afterTokens: after, code: fold.code, reason: fold.reason ?? "nothing to fold" };
  return { compacted: true, stage: hard ? "hard" : "reactive", turns, beforeTokens: before, afterTokens: after };
}
