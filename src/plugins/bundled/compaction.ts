// Compaction as a bundled plugin, not core. The loop already exposes exactly
// the seam this needs: `beforeContext` hands a plugin the projected view + the
// budget stage and accepts undoable view ops back, applied the same step. So
// auto-compaction is a `beforeContext` hook that, when the context fills, folds
// the oldest whole turns into one LLM-written summary — a reversible `replace`
// of the first folded node plus a `delete` of the rest. The raw log is
// untouched; `/undo` restores it. `/compact` is the same fold on demand.
//
// Nothing here is special-cased in the loop: it is an ordinary plugin using the
// ordinary hook, which is the whole point. Disable it like any plugin, or set
// `compaction = false` to keep it loaded but inert.

import type {
  FoxPlugin,
  BeforeContextContext,
  PluginCommandContext,
} from "../types.ts";
import type {
  ChatFn,
  ChatMessage,
  ProviderConfig,
} from "../../providers/types.ts";
import type { ViewOp } from "../../store/db.ts";
import { applyViewOps, getSession } from "../../store/db.ts";
import {
  dropViewCache,
  projectView,
  visibleNodes,
} from "../../context/view.ts";

/** Version stamped on the replace ops this plugin derives, so replay can tell a
 *  harness fold from a deliberate `ctx` edit (see ReplaceOp.version) and prune
 *  can splice it. Bump when the fold policy changes. */
const COMPACTION_VERSION = 1;

/** Turns kept verbatim after a fold, so the current task's recent context stays intact. */
const DEFAULT_KEEP_TURNS = 10;
/** Hard stage folds deeper — keep only the last couple of turns. */
const KEEP_TURNS_HARD = 2;
/** Cap on the generated summary: a fold must always shrink the window, but a
 *  long-running session's record needs room for the durable detail (goal,
 *  decisions, facts, open items) — not a 300-word sketch. */
const SUMMARY_MAX_CHARS = 10000;
/** Cap on the transcript fed to the summarizer. When a fold's history is bigger
 *  than this it is truncated from the tail, keeping the EARLIEST turns — the
 *  mission and first decisions — which is exactly the part a rolling fold would
 *  otherwise never re-see. The recent turns stay verbatim outside the fold. */
const SUMMARY_INPUT_CHARS = 24000;
/** In the hard stage, a single tool result larger than this is truncated so the rail lifts. */
const EMERGENCY_TOOL_CHARS = 4000;

/**
 * Written for a long-running, multi-domain session, not a single coding task.
 * The reader is a FUTURE instance of the assistant with zero memory: this summary
 * is its only record of everything that came before, and it has to resume work —
 * possibly hours or sessions later — as if it never lost the thread.
 */
const SUMMARY_SYSTEM = `You are condensing an assistant's conversation history into a handoff record. The reader is a FUTURE instance of the same assistant resuming this work. It has NO memory of the conversation — this summary is its entire record — so it must be able to pick up exactly where things left off, possibly long after, on a task that may be large and of any kind (coding, research, writing, planning, operations, debugging...), not just code.

Optimize for that future reader, not for brevity:
- Prefer CONCRETE SPECIFICS over general statements: names, file paths, URLs, identifiers, versions, exact values, commands run, error messages, and numbers that would change what the assistant does next. If a detail would alter a future decision, keep it.
- Completeness matters more than being short. A long session deserves a full record; only omit what is truly irrelevant.
- If the transcript below is truncated, it shows the EARLIEST turns. Focus on the durable record — the mission, the decisions, the facts — not the tail.

Organize the summary under exactly these headings. Keep each tight but information-dense; omit a heading only if there is genuinely nothing for it:

## Goal
The overarching objective — what the user ultimately wants from this work, beyond the most recent request.

## Progress
What has been accomplished so far, in rough order. Milestones, and what made each easy or hard.

## Current state
Exactly where things stand right now: the last action taken and its outcome, and the live state of anything in flight.

## Key decisions
Decisions made and WHY — the reasoning, alternatives considered, and anything tried and rejected, with the cause.

## Facts & artifacts
The concrete references the assistant will need: files and paths, symbols, URLs, ids, configs, datasets, commands and their notable outputs, and any values that matter. (Reference credentials by name/location, never by value.)

## Open items
What remains: pending tasks, unresolved questions, blockers, dead ends worth not re-walking, and the single most likely next step.

## Preferences & constraints
Standing user instructions: style, format, tools to prefer or avoid, hard constraints, and mistakes the user already corrected once (do not repeat them).

Output ONLY the summary, with these headings. No preamble and no commentary about the summarizing itself.`;

/** The projection shape the fold works on — the hook's nodes and the command's are the same. */
interface Node {
  seq: number;
  role: string;
  content: string;
  tokens: number;
}

/** One cheap completion that condenses a run of nodes. Throws on a failed call
 *  so the caller decides: the auto hook swallows it (never breaks a turn), the
 *  command reports it. */
async function summarize(
  chat: ChatFn,
  provider: ProviderConfig,
  model: string,
  nodes: Node[],
): Promise<string> {
  // serialize compactly; the point is to spend few tokens deciding what to keep
  const lines = nodes.map(
    (n) => `${n.role}: ${(n.content ?? "").trim() || "(no text)"}`,
  );
  let block = lines.join("\n");
  // a bigger history is cut from the tail, keeping the earliest turns (mission,
  // first decisions) — the recent turns stay verbatim outside the fold
  if (block.length > SUMMARY_INPUT_CHARS)
    block =
      block.slice(0, SUMMARY_INPUT_CHARS) +
      "\n…(earlier turns omitted; the most recent are kept verbatim separately)";
  const msgs: ChatMessage[] = [
    { role: "system", content: SUMMARY_SYSTEM },
    {
      role: "user",
      content: `Here is the conversation to condense:\n\n${block}`,
    },
  ];
  let text = "";
  // the summary model rides on the provider config (ChatFn takes no per-call model)
  for await (const ev of chat({ ...provider, model }, msgs, [])) {
    if (ev.type === "text") text += ev.delta;
  }
  const trimmed = text.trim();
  if (!trimmed) throw new Error("summary model returned nothing");
  return trimmed.slice(0, SUMMARY_MAX_CHARS);
}

function summaryHeader(
  foldedTurns: number,
  firstSeq: number,
  lastSeq: number,
): string {
  return `[Summary of ${foldedTurns} earlier turn(s), compacted from transcript rows ${firstSeq}–${lastSeq}. The full detail is preserved — /undo restores it.]\n\n`;
}

/** Fold everything older than the last `keepTurns` user turns into one summary
 *  node. In hard mode, also truncate oversized tool results in the KEPT set so a
 *  single huge result can't hold the rail up. Returns null when there aren't
 *  enough turns to fold; throws if the summary call fails. Replace ops carry
 *  COMPACTION_VERSION so both the hook and the command path mark them derived. */
async function buildFold(
  chat: ChatFn,
  provider: ProviderConfig,
  model: string,
  nodes: readonly Node[],
  keepTurns: number,
  hard: boolean,
): Promise<{ ops: ViewOp[]; foldedTurns: number } | null> {
  // turn boundaries are user messages; keep the last `keepTurns` of them
  const starts: number[] = [];
  nodes.forEach((n, i) => {
    if (n.role === "user") starts.push(i);
  });
  // A short session (fewer user turns than the keep window) still has a way
  // out at the hard stage: the emergency truncation of oversized tool results
  // in the kept set must run even when nothing can be folded. The old
  // `return null` here skipped it and left a short session stuck at ctxOnly.
  if (starts.length <= keepTurns && !hard) return null; // nothing older than the keep window
  const anchor =
    starts.length <= keepTurns
      ? 0
      : starts[starts.length - keepTurns]!; // index of the first KEPT user turn
  const oldSet = nodes.slice(0, anchor); // everything before the anchor folds
  const kept = nodes.slice(anchor);
  const ops: ViewOp[] = [];
  let foldedTurns = 0;
  if (oldSet.length) {
    const first = oldSet[0]!;
    const last = oldSet[oldSet.length - 1]!;
    foldedTurns = oldSet.filter((n) => n.role === "user").length;
    const summary = await summarize(chat, provider, model, oldSet);
    // replace the first folded node with the summary, delete the rest in one op
    ops.push({
      kind: "replace",
      id: first.seq,
      content: summaryHeader(foldedTurns, first.seq, last.seq) + summary,
      version: COMPACTION_VERSION,
    });
    const rest = oldSet.slice(1).map((n) => n.seq);
    if (rest.length) ops.push({ kind: "delete", ids: rest });
  }
  // hard stage: a single oversized tool result can dominate the window; truncate
  // it in the kept set so the budget rail actually lifts
  if (hard) {
    for (const n of kept) {
      if (n.role === "tool" && n.content.length > EMERGENCY_TOOL_CHARS) {
        ops.push({
          kind: "replace",
          id: n.seq,
          content:
            n.content.slice(0, EMERGENCY_TOOL_CHARS) +
            `\n\n…[truncated by compaction to relieve context pressure; full output in /ctx or /undo]`,
          version: COMPACTION_VERSION,
        });
      }
    }
  }
  return ops.length ? { ops, foldedTurns } : null;
}

export const compactionPlugin: FoxPlugin = {
  name: "bundled:compaction",
  hooks: {
    // Auto-compaction. Fires only when the budget stage says the context is
    // filling (warn) or over (ctxOnly); otherwise it returns nothing and costs
    // one cheap check. The returned ops are applied by the loop this step, so
    // the request that goes out is already compacted.
    async beforeContext(ctx: BeforeContextContext) {
      if (ctx.config.compaction === false) return;
      const stage = ctx.budget.stage;
      if (stage !== "warn" && stage !== "ctxOnly") return;
      const hard = stage === "ctxOnly";
      const keepTurns = hard
        ? KEEP_TURNS_HARD
        : (ctx.config.compactKeepTurns ?? DEFAULT_KEEP_TURNS);
      const model = ctx.config.compactModel ?? ctx.provider.model;
      // a failed summary must never break the turn — just skip compaction this step
      const plan = await buildFold(
        ctx.chat,
        ctx.provider,
        model,
        ctx.nodes,
        keepTurns,
        hard,
      ).catch(() => null);
      if (!plan) return;
      return { ops: plan.ops };
    },
  },
  commands: [
    {
      name: "/compact",
      description:
        "summarize and fold older turns to free context (reversible with /undo)",
      usage: "[keepTurns]",
      run(arg, c: PluginCommandContext) {
        const cfg = c.config;
        if (cfg && cfg.compaction === false)
          return {
            handled: true,
            output: "compaction is disabled (compaction = false in config)",
          };
        // optional keepTurns override, so a short session can be folded by hand
        // even under the auto default that protects the last N turns
        const parsed = parseInt(arg.trim(), 10);
        const keepTurns =
          Number.isFinite(parsed) && parsed >= 1
            ? parsed
            : (cfg?.compactKeepTurns ?? DEFAULT_KEEP_TURNS);
        if (!getSession(c.sessionId))
          return { handled: true, output: "no active session" };
        const nodes: Node[] = visibleNodes(projectView(c.sessionId)).map(
          (n) => ({
            seq: n.msg.seq,
            role: n.msg.role,
            content: n.content,
            tokens: n.msg.tokens,
          }),
        );
        const turns = nodes.filter((n) => n.role === "user").length;
        if (turns <= keepTurns) {
          const suggest = Math.max(1, turns - 1);
          return {
            handled: true,
            output: `nothing to compact — the session has ${turns} turn(s) and /compact keeps the last ${keepTurns} verbatim. try /compact ${suggest} to fold down to ${suggest}.`,
          };
        }
        const model = cfg?.compactModel ?? c.provider.model;
        // the summary is an LLM round-trip, so the fold runs on the command `task`
        // seam; the store change lands when it settles and /undo reverts it
        return {
          handled: true,
          storeChanged: true,
          task: async () => {
            let plan: { ops: ViewOp[]; foldedTurns: number } | null;
            try {
              plan = await buildFold(
                c.chat,
                c.provider,
                model,
                nodes,
                keepTurns,
                false,
              );
            } catch (e) {
              return `compaction failed — ${(e as Error).message}`;
            }
            if (!plan) return "nothing to compact";
            applyViewOps(
              c.sessionId,
              plan.ops,
              `compact ${plan.foldedTurns} turn(s)`,
            );
            dropViewCache(c.sessionId);
            return `compacted ${plan.foldedTurns} turn(s) into a summary — /undo restores`;
          },
        };
      },
    },
  ],
};
