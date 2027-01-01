import type { ChatMessage } from "../providers/types.ts";
import { estimateTokens } from "../providers/models.ts";
import {
  currentViewGeneration,
  projectView,
  parseToolCalls,
  viewCursor,
  viewPairing,
  type ViewNode,
} from "./view.ts";

function marker(seq: number, role?: string): string {
  return role === "system" ? `[s${seq}]` : `[${seq}]`;
}

/**
 * Marker echo stripper. Weak models see `[N]` on every message and start
 * "predicting" one at the top of their own reply; stored verbatim, the next
 * render shows `[13] [12] …` and the echo compounds. Applied at store time
 * only (turn.ts) — rendering stays verbatim, so the transcript is the truth
 * and a pre-fix poisoned session is the agent's to ctx away.
 */
export function stripEchoedMarkers(text: string): string {
  // accepts BOTH dialects: sessions poisoned before the [mN] -> [N] rename
  // still strip, and new [N] echoes strip identically
  return text.replace(/^\s*(?:\[m?\d+\][ \t]*)+/, "");
}

/**
 * Per-node render memo.
 *
 * `renderContext` runs on every step of every turn, and within a turn the view
 * differs from the previous step only by the new tail — yet every node was
 * re-formatted (marker concat, tool_call filtering, media JSON.parse) each
 * time. Message rows are immutable and a "replace" is an op that changes
 * `ViewNode.content`, so (content, deleted, summary, kept-call ids) fully
 * determine a node's rendered shape; the entry is rebuilt only when one of
 * those changes. Keyed by message id, which is unique per session, so a stale
 * entry from a deleted session can never collide with a live one.
 */
interface RenderedNode {
  content: string;
  deleted: boolean;
  summary?: string;
  /** kept tool_call ids joined — the only part of an assistant entry that depends on other nodes */
  callsKey: string;
  /**
   * For a tool node: whether its result currently sits immediately after the
   * call it answers. Part of the memo key because pairing depends on OTHER
   * nodes' positions and delete ops (see pairedCallIds) — hiding the message
   * between a call and its result makes a previously unpaired node render,
   * without touching a single field of its own row.
   */
  pairedKey: string;
  /** whether [N] prefixes were rendered — part of the memo key, /reload can flip it */
  markers: boolean;
  /** the message to emit, or undefined when the node renders to nothing */
  msg?: ChatMessage;
  /** deleted-with-summary note, queued into the pending summaries */
  note?: string;
}
const renderedNodes = new Map<string, RenderedNode>();
const RENDER_CACHE_MAX = 50_000;
/**
 * Bound the render memo by dropping the COLDEST entries.
 *
 * This used to `clear()` the whole map once it passed the cap, which has two
 * bad properties: peak memory is the full cap (nothing is freed until it is
 * entirely blown away), and the very next node re-renders into an empty map, so
 * a long session alternates between "all warm" and "all cold" — paying a full
 * re-render of the transcript right after every eviction. Evicting oldest-first
 * keeps the recent tail (the part a session actually re-renders) warm and holds
 * memory flat instead of sawtoothing.
 *
 * Map iteration order is insertion order, and every hit moves its entry to the
 * end, so the first key is the least recently used. Ids are never reused.
 */
function evictRendered(): void {
  // drop a batch rather than one-per-insert: deleting from the front is O(1)
  // amortized per entry, but doing it on every single insert turns a long
  // replay into a per-node bookkeeping cost
  if (renderedNodes.size <= RENDER_CACHE_MAX) return;
  const drop =
    renderedNodes.size - RENDER_CACHE_MAX + Math.floor(RENDER_CACHE_MAX * 0.1);
  let n = 0;
  for (const k of renderedNodes.keys()) {
    if (n++ >= drop) break;
    renderedNodes.delete(k);
  }
}

/**
 * Assembled-history cache.
 *
 * `renderContext` runs on every step of a turn, and within a turn the view
 * differs from the previous step by the rows appended since — yet the walk
 * below is O(view) even when every node is a memo hit (Map lookup + key build +
 * push per node; measured 27–40 ms on a 12k-message session after ONE appended
 * row). Two ways to avoid it, both kept here:
 *
 *  - an unchanged view (`key` equal) returns the cached prefix as-is;
 *  - a view that only GREW extends the cached prefix with the new tail instead
 *    of re-walking the whole history. That is only sound while nothing already
 *    rendered can change: no op arrived, no visibility flipped (`stateRev`), the
 *    old nodes are still a prefix of the projection, and the pairing set did not
 *    gain a call id an already-rendered node reads (a late tool result can turn
 *    an unpaired assistant call into a kept one).
 *
 * `dropRenderCache` runs on /reload and session delete, where markers can flip
 * or node ids could collide.
 */
interface HistoryCache {
  /** `<sessionId>:<thread>:<generation>:<markers>` — the full-equality key */
  key: string;
  /** the history WITHOUT the system message, safe to append to */
  out: ChatMessage[];
  /** how many view nodes the cached `out` accounts for */
  nodesLen: number;
  /** last node consumed — identity check that the projection is still a prefix */
  lastNode: ViewNode | undefined;
  /** viewCursor() at the time of the last extension */
  msgSeq: number;
  opSeq: number;
  stateRev: number;
  /** size of the pairing's toolIds set; growth can change an earlier node */
  toolIdsSize: number;
  markers: boolean;
  generation: number;
  sessionId: string;
}
let historyCache: HistoryCache | null = null;
export function dropRenderCache(): void {
  historyCache = null;
}

function renderNode(
  n: ViewNode,
  callsKey: string,
  pairedKey: string,
  visibleToolIds: Set<string>,
  markers: boolean,
): RenderedNode {
  const m = n.msg;
  const tag = markers ? `${marker(m.seq, m.role)} ` : "";
  const base = {
    content: n.content,
    deleted: n.deleted,
    summary: n.summary,
    callsKey,
    pairedKey,
    markers,
  };

  if (n.deleted) {
    return {
      ...base,
      note: n.summary
        ? `(ctx: ${markers ? `${marker(m.seq, m.role)} ` : ""}summarized away) ${n.summary}`
        : undefined,
    };
  }
  if (m.role === "user") {
    const msg: ChatMessage = {
      role: "user",
      content: `${tag}${n.content}`,
    };
    // an `@path` media mention attaches to the user message exactly as a
    // tool's media attaches to its result row
    if (m.media) {
      try {
        msg.media = JSON.parse(m.media);
      } catch {} // a corrupt media blob degrades to the text, never a failed turn
    }
    return { ...base, msg };
  }
  if (m.role === "assistant") {
    let calls: { id: string; name: string; arguments: string }[] | undefined;
    if (m.tool_calls) {
      // keep only calls whose tool result is still visible (API requires 1:1 pairing)
      const kept = parseToolCalls(m).filter((c) => visibleToolIds.has(c.id));
      if (kept.length) calls = kept;
    }
    // stored content renders verbatim (markers were already stripped at store
    // time); a session poisoned before that fix is the agent's to ctx away
    const text = n.content ? `${tag}${n.content}` : "";
    if (!text && !calls) return base; // renders to nothing
    const msg: ChatMessage = { role: "assistant", content: text };
    if (calls) msg.tool_calls = calls;
    return { ...base, msg };
  }
  if (m.role === "tool") {
    // an unpaired result has no call in the request to answer — see
    // pairedCallIds. Rendering it would be an orphan tool message, which is as
    // malformed as the call it was meant to answer.
    if (!visibleToolIds.has(m.tool_call_id!)) return base;
    const msg: ChatMessage = {
      role: "tool",
      tool_call_id: m.tool_call_id!,
      content: `${tag}${n.content}`,
    };
    if (m.media) {
      try {
        msg.media = JSON.parse(m.media);
      } catch {} // a corrupt media blob degrades to the text note, never a failed turn
    }
    return { ...base, msg };
  }
  return base; // think + system: storage-only
}

/**
 * Build the request messages: system prompt, then history, then optionally an
 * ephemeral tail.
 *
 * `trailing` is the per-step slot (see loop/prompt.ts buildRuntimeHeader). It
 * is appended AFTER `flush()` and is never persisted, so the prefix
 * [system … history] stays byte-identical from step to step and only the tail
 * pays for changing bytes. It must therefore always be the LAST message — a
 * volatile block sitting anywhere earlier changes the sequence from that point
 * on and re-bills every message behind it, which is exactly what the live
 * figure inside the system prompt did to every step.
 */
/**
 * The short user line that follows a continuation prefill.
 *
 * Ending a request on an `assistant` message is Anthropic-only: OpenAI-shaped
 * endpoints and Gemini want the turn to be the model's to take. So the prefill
 * is followed by this line — the same shape the loop's own mid-answer resume
 * uses (`RESUME_PROMPT` in loop/turn.ts). It says what to do next, not what
 * happened: the reasoning above it is the model's own.
 */
const CONTINUE_FOLLOWUP =
  "(continue from where you stopped — pick the thought above up, do not repeat it)";

/**
 * Append the rendered form of `nodes[from..]` to `out`.
 *
 * Split out of `renderContext` so an incremental extension can resume at the
 * first node it has not rendered yet instead of re-walking the whole history —
 * the cache-hit path only covers an UNCHANGED view, and a turn step appends a
 * row every time, so the expensive case was the one right after an append.
 *
 * `pending` is internal: every call starts and ends with an empty queue, which
 * is what makes resuming safe (no summary is left half-emitted at the seam).
 */
function appendRendered(
  nodes: ViewNode[],
  from: number,
  out: ChatMessage[],
  visibleToolIds: Set<string>,
  markers: boolean,
): void {
  /**
   * Compaction summaries waiting to be emitted.
   *
   * Two things make this a queue rather than a direct push.
   *
   * First, the role. A summary used to be rendered as `role: "user"`, which
   * makes the harness speak in the user's voice: the model cannot tell that
   * note apart from something the person actually typed, and the summary text
   * is model output, so anything imperative inside it arrives with the
   * authority of a user instruction. The summary is the model's own recap of
   * its own conversation, so the assistant channel is where it belongs.
   *
   * Second, the placement. `assistant` is the one role that cannot go anywhere:
   * a tool result has to follow the assistant turn that called it with nothing
   * in between, so a summary landing between an assistant's tool_calls and a
   * surviving result would be a malformed request rather than a cosmetic
   * problem. Holding summaries across `tool` messages keeps that pairing
   * intact; `role: "user"` never hit this because a user message between the
   * two is (wrongly) tolerated by both providers.
   */
  const pending: string[] = [];
  const flush = () => {
    if (!pending.length) return;
    out.push({ role: "assistant", content: pending.join("\n") });
    pending.length = 0;
  };

  for (let i = from; i < nodes.length; i++) {
    const n = nodes[i]!;
    const m = n.msg;
    // the kept-calls key is computed even on a memo hit: it is the one input
    // that can change under an immutable row (an op hid a tool result)
    const callsKey =
      m.role === "assistant" && m.tool_calls && !n.deleted
        ? parseToolCalls(m)
            .filter((c) => visibleToolIds.has(c.id))
            .map((c) => c.id)
            .join(",")
        : "";
    const pairedKey =
      m.role === "tool" && m.tool_call_id
        ? visibleToolIds.has(m.tool_call_id)
          ? "1"
          : "0"
        : "";
    let r = renderedNodes.get(m.id);
    if (
      r &&
      r.content === n.content &&
      r.deleted === n.deleted &&
      r.summary === n.summary &&
      r.callsKey === callsKey &&
      r.pairedKey === pairedKey &&
      r.markers === markers
    ) {
      // refresh recency so eviction walks genuinely-cold entries first
      renderedNodes.delete(m.id);
      renderedNodes.set(m.id, r);
    } else {
      r = renderNode(n, callsKey, pairedKey, visibleToolIds, markers);
      renderedNodes.set(m.id, r);
      evictRendered();
    }
    if (r.note) {
      pending.push(r.note);
      continue;
    }
    if (!r.msg) continue;
    // deliberately no flush before tool messages: see `pending`
    if (r.msg.role !== "tool") flush();
    out.push(r.msg);
  }
  flush();
}

/**
 * The system message plus a copy of the cached history, then the ephemeral
 * tail. The copy is what keeps `historyCache.out` append-only: a caller can
 * freely mutate the array it gets back.
 */
function assemble(
  systemPrompt: string,
  history: ChatMessage[],
  opts: { trailing?: string; prefill?: string },
): ChatMessage[] {
  const out: ChatMessage[] = [{ role: "system", content: systemPrompt }];
  for (const m of history) out.push(m);
  // Ephemeral and last: rebuilt every step, never written to storage. Only the
  // bytes after this point may vary — the runtime header, then a `/continue`
  // prefill plus its one-line follow-up (so the model continues the thought it
  // stopped inside, and the request stays well-formed on every provider).
  // Nothing stable sits behind them, so the prefix above keeps its provider
  // cache breakpoint intact.
  if (opts.trailing) out.push({ role: "user", content: opts.trailing });
  if (opts.prefill) {
    out.push({ role: "assistant", content: opts.prefill });
    out.push({ role: "user", content: CONTINUE_FOLLOWUP });
  }
  return out;
}

/**
 * Could appending the new tail change how an ALREADY-rendered node renders?
 *
 * Only through pairing: an assistant row whose calls were unpaired becomes
 * paired when its result lands, and pairing requires the result to IMMEDIATELY
 * follow (skipping deleted and storage-only rows). So only the last rendered
 * node can be affected — and only if it is an assistant with calls that just
 * gained pairing. Everything else a new row could touch (a replaced body, a
 * hidden node, an un-orphaned result) moves `opSeq` or `stateRev`, which the
 * caller checks separately.
 *
 * `prevToolCount` is the size of the pairing set the cached nodes were rendered
 * against; when it is unchanged, no call gained a result and nothing can have
 * moved. Otherwise the one candidate is the last node the cache consumed.
 */
function prefixGainedPairing(
  nodes: ViewNode[],
  renderedLen: number,
  prevToolCount: number,
  toolIds: Set<string>,
): boolean {
  if (toolIds.size === prevToolCount) return false;
  let i = renderedLen - 1;
  while (i >= 0) {
    const n = nodes[i]!;
    if (!n.deleted && n.msg.role !== "think" && n.msg.role !== "system") break;
    i--;
  }
  if (i < 0) return false;
  const n = nodes[i]!;
  if (n.msg.role !== "assistant" || !n.msg.tool_calls) return false;
  // a call of this row that has a result NOW had none when the row rendered
  return parseToolCalls(n.msg).some((c) => toolIds.has(c.id));
}

export function renderContext(
  sessionId: string,
  systemPrompt: string,
  opts: { markers?: boolean; trailing?: string; prefill?: string } = {},
): ChatMessage[] {
  const markers = opts.markers ?? true;
  // Project FIRST: the cache key must be the watermark AFTER the projection is
  // up to date, not before. On a cold session `viewStamp` read "0:0", matched
  // an empty-history entry cached under the same "0:0" key, and returned only
  // [system] — omitting every message. The stamp read here is then the stamp
  // stored below, so the entry is never filed under a stale watermark.
  const view = projectView(sessionId);
  const gen = currentViewGeneration();
  const cur = viewCursor(sessionId);
  const hKey = `${sessionId}:${cur.msgSeq}:${cur.opSeq}:${cur.stateRev}:${gen}:${markers ? 1 : 0}`;
  if (historyCache?.key === hKey)
    return assemble(systemPrompt, historyCache.out, opts);

  // "visible" is not enough for a tool result: the provider also requires it to
  // sit immediately after the call it answers (see pairedCallIds). An aborted
  // step leaves both halves in the transcript, minutes apart and with a steer
  // between them, which the API rejects as "Tool result is missing".
  const { toolIds, paired } = viewPairing(sessionId);

  // ---- can the cached prefix be extended instead of re-walked? -------------
  // A turn step appends rows every time, so the exact-key hit above almost
  // never fires; without this the whole history was re-walked after every
  // append (measured 27–40 ms at 12k messages). Sound only while nothing
  // already rendered can change: no op landed since the cache was built
  // (`opSeq` equal), no visibility flipped (`stateRev`), the pairing did not
  // gain a call id an earlier assistant row reads, the projection still
  // starts with the nodes the cache consumed, and markers/widths are the same.
  const prev = historyCache;
  const extend =
    prev !== null &&
    prev.sessionId === sessionId &&
    prev.generation === gen &&
    prev.markers === markers &&
    prev.opSeq === cur.opSeq &&
    prev.stateRev === cur.stateRev &&
    prev.nodesLen > 0 &&
    prev.nodesLen <= view.length &&
    view[prev.nodesLen - 1] === prev.lastNode &&
    prev.toolIdsSize <= toolIds.size &&
    !prefixGainedPairing(view, prev.nodesLen, prev.toolIdsSize, toolIds);

  if (extend) {
    appendRendered(view, prev.nodesLen, prev.out, toolIds, markers);
    // re-key so the very next call with no new rows is an exact hit
    prev.key = hKey;
    prev.nodesLen = view.length;
    prev.lastNode = view[view.length - 1];
    prev.msgSeq = cur.msgSeq;
    prev.opSeq = cur.opSeq;
    prev.stateRev = cur.stateRev;
    prev.toolIdsSize = toolIds.size;
    return assemble(systemPrompt, prev.out, opts);
  }

  const out: ChatMessage[] = [];
  appendRendered(view, 0, out, toolIds, markers);
  historyCache = {
    key: hKey,
    out,
    nodesLen: view.length,
    lastNode: view[view.length - 1],
    msgSeq: cur.msgSeq,
    opSeq: cur.opSeq,
    stateRev: cur.stateRev,
    toolIdsSize: toolIds.size,
    markers,
    generation: gen,
    sessionId,
  };
  return assemble(systemPrompt, out, opts);
}

/** Estimated tokens of what would actually be sent (markers included). */
export function viewTokenEstimate(nodes: ViewNode[]): number {
  let total = 0;
  for (const n of nodes) {
    if (n.deleted) continue;
    total += nodeTokenEstimate(n);
  }
  return total;
}

/**
 * Per-node token estimate memo.
 *
 * `estimateTokens` walks every character of a body, and `nodeTokenEstimate` is
 * reached from the status bar's repaint path — which a streamed token pushes on
 * every delta and the spinner's 140 ms tick pushes again. On a 450-node session
 * that was 154 ms per walk, tens of times a second: the UI froze while a turn
 * ran, on transcripts of any size (measured 2026-12-08 on a 2820-message
 * session; a 29 KB session was equally slow because the driver is the turn, not
 * the history).
 *
 * The inputs are the node's view-level `content`, whether it carries media, and
 * its raw `tool_calls` — everything else in the formula is derived from `seq`
 * and `role`. All three are stable until an op rewrites them, so the entry is
 * valid while they agree. That comparison is a reference check (the view hands
 * back the same string objects), not a re-scan: `content` is the same object
 * for an untouched node, and a replace installs a new one, which misses.
 *
 * Keyed by message id, which is unique per session, so a stale entry from an
 * evicted session can never collide with a live node — same contract as
 * `callCache`. Ids are never reused, so eviction is memory management only.
 */
const tokenEstimates = new Map<
  string,
  { content: string; media: boolean; calls: string; tokens: number }
>();
const TOKEN_ESTIMATE_MAX = 50_000;

/** Drop the oldest batch once over the cap. Same sawtooth-avoiding rule as
 *  `evictRendered`: a full clear would empty the map the very next node reads. */
function evictTokenEstimates(): void {
  if (tokenEstimates.size <= TOKEN_ESTIMATE_MAX) return;
  const drop =
    tokenEstimates.size -
    TOKEN_ESTIMATE_MAX +
    Math.floor(TOKEN_ESTIMATE_MAX * 0.1);
  let n = 0;
  for (const k of tokenEstimates.keys()) {
    if (n++ >= drop) break;
    tokenEstimates.delete(k);
  }
}

/** Estimated tokens a single node costs to send: content, its [N] marker,
 *  per-message framing, attachments, and any tool-call arguments. */
export function nodeTokenEstimate(n: ViewNode): number {
  const media = !!n.msg.media;
  const calls = n.msg.role === "assistant" ? (n.msg.tool_calls ?? "") : "";
  const hit = tokenEstimates.get(n.msg.id);
  if (
    hit &&
    hit.content === n.content &&
    hit.media === media &&
    hit.calls === calls
  ) {
    // LRU touch: the eviction above walks insertion order, so a hit has to move
    // behind everything it outranks or a live tail gets dropped for cold history
    tokenEstimates.delete(n.msg.id);
    tokenEstimates.set(n.msg.id, hit);
    return hit.tokens;
  }
  let total = estimateTokens(n.content) + estimateTokens(marker(n.msg.seq)) + 4;
  // flat per-attachment estimate, matching what turn.ts bills at append time
  if (media) total += 1500;
  if (n.msg.role === "assistant" && n.msg.tool_calls) {
    for (const c of parseToolCalls(n.msg)) total += estimateTokens(c.arguments);
  }
  tokenEstimates.set(n.msg.id, {
    content: n.content,
    media,
    calls,
    tokens: total,
  });
  evictTokenEstimates();
  return total;
}
