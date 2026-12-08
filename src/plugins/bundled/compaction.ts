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

import type { FoxPlugin, BeforeContextContext, PluginCommandContext } from "../types.ts";
import type { ChatFn, ChatMessage, ProviderConfig } from "../../providers/types.ts";
import type { ViewOp } from "../../store/db.ts";
import { applyViewOps, getSession } from "../../store/db.ts";
import { dropViewCache, projectView, visibleNodes } from "../../context/view.ts";

/** Version stamped on the replace ops this plugin derives, so replay can tell a
 *  harness fold from a deliberate `ctx` edit (see ReplaceOp.version) and prune
 *  can splice it. Bump when the fold policy changes. */
const COMPACTION_VERSION = 1;

/** Turns kept verbatim after a fold, so the current task's recent context stays intact. */
const DEFAULT_KEEP_TURNS = 10;
/** Hard stage folds deeper — keep only the last couple of turns. */
const KEEP_TURNS_HARD = 2;
/** Cap on the generated summary, so a huge history can't fold into a huge node. */
const SUMMARY_MAX_CHARS = 4000;
/** In the hard stage, a single tool result larger than this is truncated so the rail lifts. */
const EMERGENCY_TOOL_CHARS = 4000;

const SUMMARY_SYSTEM = `You are compacting an AI coding agent's conversation to save context. Write a concise summary (under 300 words) of the transcript you are given, preserving: the user's goals and explicit instructions, decisions made and their reasons, important file paths and code facts, and the current state of any task in progress. Drop pleasantries and verbose tool output. Use terse bullet points. Output only the summary.`;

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
async function summarize(chat: ChatFn, provider: ProviderConfig, model: string, nodes: Node[]): Promise<string> {
  // serialize compactly; the point is to spend few tokens deciding what to keep
  const lines = nodes.map((n) => `${n.role}: ${(n.content ?? "").trim() || "(no text)"}`);
  let block = lines.join("\n");
  if (block.length > SUMMARY_MAX_CHARS * 3) block = block.slice(0, SUMMARY_MAX_CHARS * 3) + "\n…(truncated)";
  const msgs: ChatMessage[] = [
    { role: "system", content: SUMMARY_SYSTEM },
    { role: "user", content: `Summarize the earlier conversation:\n\n${block}` },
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

function summaryHeader(foldedTurns: number, firstSeq: number, lastSeq: number): string {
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
  if (starts.length <= keepTurns) return null; // nothing older than the keep window
  const anchor = starts[starts.length - keepTurns]!; // index of the first KEPT user turn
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
    ops.push({ kind: "replace", id: first.seq, content: summaryHeader(foldedTurns, first.seq, last.seq) + summary, version: COMPACTION_VERSION });
    const rest = oldSet.slice(1).map((n) => n.seq);
    if (rest.length) ops.push({ kind: "delete", ids: rest });
  }
  // hard stage: a single oversized tool result can dominate the window; truncate
  // it in the kept set so the budget rail actually lifts
  if (hard) {
    for (const n of kept) {
      if (n.role === "tool" && n.content.length > EMERGENCY_TOOL_CHARS) {
        ops.push({ kind: "replace", id: n.seq, content: n.content.slice(0, EMERGENCY_TOOL_CHARS) + `\n\n…[truncated by compaction to relieve context pressure; full output in /ctx or /undo]`, version: COMPACTION_VERSION });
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
      const keepTurns = hard ? KEEP_TURNS_HARD : (ctx.config.compactKeepTurns ?? DEFAULT_KEEP_TURNS);
      const model = ctx.config.compactModel ?? ctx.provider.model;
      // a failed summary must never break the turn — just skip compaction this step
      const plan = await buildFold(ctx.chat, ctx.provider, model, ctx.nodes, keepTurns, hard).catch(() => null);
      if (!plan) return;
      return { ops: plan.ops };
    },
  },
  commands: [
    {
      name: "/compact",
      description: "summarize and fold older turns to free context (reversible with /undo)",
      usage: "[keepTurns]",
      run(arg, c: PluginCommandContext) {
        const cfg = c.config;
        if (cfg && cfg.compaction === false) return { handled: true, output: "compaction is disabled (compaction = false in config)" };
        // optional keepTurns override, so a short session can be folded by hand
        // even under the auto default that protects the last N turns
        const parsed = parseInt(arg.trim(), 10);
        const keepTurns = Number.isFinite(parsed) && parsed >= 1 ? parsed : (cfg?.compactKeepTurns ?? DEFAULT_KEEP_TURNS);
        if (!getSession(c.sessionId)) return { handled: true, output: "no active session" };
        const nodes: Node[] = visibleNodes(projectView(c.sessionId)).map((n) => ({ seq: n.msg.seq, role: n.msg.role, content: n.content, tokens: n.msg.tokens }));
        const turns = nodes.filter((n) => n.role === "user").length;
        if (turns <= keepTurns) {
          const suggest = Math.max(1, turns - 1);
          return { handled: true, output: `nothing to compact — the session has ${turns} turn(s) and /compact keeps the last ${keepTurns} verbatim. try /compact ${suggest} to fold down to ${suggest}.` };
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
              plan = await buildFold(c.chat, c.provider, model, nodes, keepTurns, false);
            } catch (e) {
              return `compaction failed — ${(e as Error).message}`;
            }
            if (!plan) return "nothing to compact";
            applyViewOps(c.sessionId, plan.ops, `compact ${plan.foldedTurns} turn(s)`);
            dropViewCache(c.sessionId);
            return `compacted ${plan.foldedTurns} turn(s) into a summary — /undo restores`;
          },
        };
      },
    },
  ],
};
