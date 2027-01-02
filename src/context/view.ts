import {
  allMessages,
  messagesAfter,
  allOps,
  opsAfter,
  getMessageWithMedia,
  type DeleteOp,
  type MessageRow,
  type ReplaceOp,
  type RestoreOp,
  type ViewOp,
} from "../store/db.ts";

export interface ParsedCall {
  id: string;
  name: string;
  arguments: string;
}

/**
 * Parsed `msg.tool_calls`, memoized on the immutable row. The render path used
 * to JSON.parse every assistant node's call list on every step of every turn —
 * the single most repeated parse in the loop. Message rows never change once
 * written, so the raw string is the cache key's version stamp.
 */
const callCache = new Map<string, { raw: string; parsed: ParsedCall[] }>();

/**
 * Drop memoized parses belonging to one projection.
 *
 * `callCache` is keyed by message id with no size bound, so a process that has
 * visited many sessions accumulates an entry for every assistant node it ever
 * rendered, long after the session is closed. Tying it to the projection's
 * lifetime is the natural bound: the ids are exactly the ones that projection
 * owned, and a re-read after eviction simply re-parses.
 */
function dropCallCacheFor(c: ViewCache): void {
  for (const n of c.nodes) if (n.msg.tool_calls) callCache.delete(n.msg.id);
}
export function parseToolCalls(msg: MessageRow): ParsedCall[] {
  if (!msg.tool_calls) return [];
  const hit = callCache.get(msg.id);
  if (hit && hit.raw === msg.tool_calls) return hit.parsed;
  let parsed: ParsedCall[] = [];
  try {
    const v: unknown = JSON.parse(msg.tool_calls);
    // A corrupt row (`{}`, `"x"`) used to be cast to ParsedCall[] and blow up
    // on `.map` during projection; only an array is a tool-call list.
    if (Array.isArray(v)) parsed = v as ParsedCall[];
  } catch {}
  callCache.set(msg.id, { raw: msg.tool_calls, parsed });
  return parsed;
}

export interface ViewNode {
  msg: MessageRow;
  content: string; // view-level (post replace)
  deleted: boolean;
  /** set by a delete op, cleared by restore — the sticky half of `deleted` */
  hidden?: boolean;
  summary?: string;
  orphan?: boolean; // hidden because its parent assistant is hidden
  /**
   * Set by a replace op the harness derived (presentation truncation), holding
   * the policy version that produced `content`. Absent for a `ctx`-authored
   * replace (a deliberate edit) and for an untouched node.
   *
   * The distinction matters to every consumer: a host may show the STORED
   * original behind an explicit reveal when this is set, and a replay can
   * re-derive the text when the policy changes — neither is safe on an
   * agent-authored edit, which must never be second-guessed.
   */
  replaceVersion?: number;
  /**
   * Set when this node's body was dropped from the resident projection because
   * an op hid it (see `applyOp`'s delete branch). The stored row still has it;
   * a restore reads it back.
   */
  bodyDropped?: boolean;
}

function applyOp(c: ViewCache, op: ViewOp, sessionId: string): void {
  if (op.kind === "replace") {
    const { id, content, version } = op as ReplaceOp;
    const n = c.bySeq.get(id);
    if (n) {
      n.content = content;
      n.replaceVersion = version;
    }
  } else if (op.kind === "restore") {
    const { ids } = op as RestoreOp;
    for (const id of ids) {
      const n = c.bySeq.get(id);
      // no orphan check needed here: restoring a parent re-adds its calls to
      // the visible set and rechecks every dependent tool node below
      if (n) {
        if (n.bodyDropped) {
          // the body was dropped while hidden; un-hiding needs the stored row
          const row = getMessageWithMedia(sessionId, n.msg.seq);
          if (row) n.msg = row;
          n.content = row ? row.content : "";
          n.bodyDropped = false;
        }
        n.hidden = false;
        n.summary = undefined;
        n.deleted = !!n.orphan;
        // A harness-derived replace (presentation truncation) is a view op
        // too: restoring the node must bring the stored original back, which
        // is what the truncation marker's "ctx restore" promise says.
        if (n.replaceVersion !== undefined) {
          n.content = n.msg.content;
          n.replaceVersion = undefined;
        }
        const calls = c.callsOf.get(n.msg.seq);
        if (calls) {
          for (const cid of calls) c.visibleCalls.add(cid);
          recheckTools(c, calls);
        }
      }
    }
  } else {
    const { ids, summary } = op as DeleteOp;
    let first = true;
    for (const id of ids) {
      const n = c.bySeq.get(id);
      if (!n || n.hidden) continue;
      n.hidden = true;
      n.deleted = true;
      // An op-hidden node never renders and is never sent, so its body is dead
      // weight in the resident projection: a 6.8k-message session whose
      // compaction had hidden 97 screenshots still held 66MB of base64 and
      // text in the view cache. Drop what the stored row carries; a
      // ctx-authored edit (which the row does not hold) is kept as-is, and the
      // restore branch above reads the row back if the node is ever un-hidden.
      if (n.content === n.msg.content) {
        n.content = "";
        n.msg.content = "";
        n.msg.media = null;
        n.bodyDropped = true;
      }
      if (summary && first) {
        n.summary = summary;
        first = false;
      }
      // an op-hidden assistant's calls are gone from the request — its tool
      // results just became orphans, and only those need rechecking
      const calls = c.callsOf.get(n.msg.seq);
      if (calls) {
        for (const cid of calls) c.visibleCalls.delete(cid);
        recheckTools(c, calls);
      }
    }
  }
}

/**
 * The tool calls that are correctly paired ON THE WIRE: an assistant's call
 * together with the result that immediately follows it.
 *
 * Every provider requires that adjacency — a tool_call must be answered by a
 * tool role message before anything else is sent. The view's own orphan rule
 * (`visibleCalls`) only asks whether a result EXISTS anywhere, which is not the
 * same question: an aborted step persists its assistant row with the calls
 * already on it, the detached tool keeps running and appends its result minutes
 * later at the end of the transcript, and in between sits whatever the abort
 * path persisted (a parked steer, a system note). Both halves then survive into
 * the request, out of order, and the provider rejects the whole turn with
 * "Tool result is missing for tool call …".
 *
 * Dropping BOTH unpaired halves is the only safe repair: dropping just the call
 * leaves an orphan result, dropping just the result leaves a call with no
 * answer. The stored rows are never touched — this is a render-time view of
 * what may go on the wire, so `ctx restore` and /undo still see the originals.
 *
 * Deleted nodes are skipped (they do not render, so they cannot separate a
 * pair), and so are `think`/`system` rows — storage-only, never sent.
 */
export function pairedCallIds(view: ViewNode[]): Set<string> {
  const paired = new Set<string>();
  for (let i = 0; i < view.length; i++) {
    const n = view[i]!;
    if (n.deleted || n.msg.role !== "assistant" || !n.msg.tool_calls) continue;
    const calls = new Set(parseToolCalls(n.msg).map((c) => c.id));
    if (!calls.size) continue;
    // the batch: consecutive tool results answering THIS assistant's calls
    for (let j = i + 1; j < view.length; j++) {
      const m = view[j]!;
      if (m.deleted) continue;
      if (m.msg.role === "think" || m.msg.role === "system") continue;
      if (m.msg.role !== "tool" || !m.msg.tool_call_id) break;
      // a second result for an already-answered call is not part of this batch
      if (!calls.has(m.msg.tool_call_id) || paired.has(m.msg.tool_call_id))
        break;
      paired.add(m.msg.tool_call_id);
    }
  }
  return paired;
}

/** The tool calls that may go on the wire, plus the tool-result ids answering them. */
export interface ViewPairing {
  /** `pairedCallIds` result: assistant calls with an adjacent tool result */
  paired: Set<string>;
  /** tool_call ids whose result is visible AND paired */
  toolIds: Set<string>;
  /** cache key: the view watermark plus `stateRev` (see ViewCache.stateRev) */
  key: string;
  /** how many leading nodes this pairing accounts for */
  nodesLen: number;
  /** identity of the node at nodesLen-1: the projection must still be a prefix */
  lastNode: ViewNode | undefined;
  /** log cursors when this pairing was computed */
  opSeq: number;
  stateRev: number;
}

/** Add the pairings contributed by `nodes[from..]` into the two sets. */
function pairWalk(
  nodes: ViewNode[],
  from: number,
  paired: Set<string>,
  toolIds: Set<string>,
): void {
  for (let i = from; i < nodes.length; i++) {
    const n = nodes[i]!;
    if (n.deleted || n.msg.role !== "assistant" || !n.msg.tool_calls) continue;
    const calls = new Set(parseToolCalls(n.msg).map((c) => c.id));
    if (!calls.size) continue;
    // the batch: consecutive tool results answering THIS assistant's calls
    for (let j = i + 1; j < nodes.length; j++) {
      const m = nodes[j]!;
      if (m.deleted) continue;
      if (m.msg.role === "think" || m.msg.role === "system") continue;
      if (m.msg.role !== "tool" || !m.msg.tool_call_id) break;
      // a second result for an already-answered call is not part of this batch
      if (!calls.has(m.msg.tool_call_id) || paired.has(m.msg.tool_call_id))
        break;
      paired.add(m.msg.tool_call_id);
      toolIds.add(m.msg.tool_call_id);
    }
  }
}

/**
 * The pairing of one session's visible view, memoized and INCREMENTAL.
 *
 * `pairedCallIds` is a full O(view) walk, and TWO consumers per turn step need
 * it - `renderContext` (to drop unpaired halves) and `estimateViewTokens` (to
 * skip nodes that render to nothing). On a 21k-node session one walk measured
 * 3-30 ms; a turn step appends rows, so a memo keyed only on the watermark
 * missed on every step and re-walked everything. This extends the previous
 * result instead:
 *
 *  - the cursors must be unchanged (`opSeq`/`stateRev`): any op, or any
 *    visibility flip, invalidates and forces a full re-walk;
 *  - the prefix must still be the same nodes (`lastNode` identity);
 *  - only the batch that reaches the end of the prefix can continue into the
 *    appended rows, so the walk resumes at that batch's assistant owner after
 *    removing the pairings it contributed. Everything before it is provably
 *    unaffected: a pair needs the result IMMEDIATELY after its call.
 *
 * Callers must not mutate the returned sets.
 */
export function viewPairing(sessionId: string): ViewPairing {
  const c = views.get(sessionId);
  if (!c)
    return {
      paired: new Set(),
      toolIds: new Set(),
      key: "0:0:0",
      nodesLen: 0,
      lastNode: undefined,
      opSeq: 0,
      stateRev: 0,
    };
  const key = viewKey(sessionId);
  const prev = c.pairing;
  if (prev && prev.key === key) return prev;
  const nodes = c.nodes;

  const canExtend =
    prev !== undefined &&
    prev.opSeq === c.lastOpSeq &&
    prev.stateRev === c.stateRev &&
    prev.nodesLen <= nodes.length &&
    (prev.nodesLen === 0 || nodes[prev.nodesLen - 1] === prev.lastNode);

  if (canExtend && prev) {
    const { paired, toolIds } = prev;
    // The batch reaching the end of the prefix may now continue: rewind to the
    // assistant that owns it and drop what it contributed.
    let resume = prev.nodesLen;
    for (let k = prev.nodesLen - 1; k >= 0; k--) {
      const n = nodes[k]!;
      if (n.deleted || n.msg.role === "think" || n.msg.role === "system")
        continue;
      if (n.msg.role === "tool") continue;
      if (n.msg.role === "assistant" && n.msg.tool_calls) resume = k;
      break;
    }
    if (resume < prev.nodesLen) {
      for (let i = resume + 1; i < prev.nodesLen; i++) {
        const n = nodes[i]!;
        const id = n.msg.tool_call_id;
        if (n.msg.role === "tool" && id && paired.has(id)) {
          paired.delete(id);
          toolIds.delete(id);
        }
      }
    }
    pairWalk(nodes, resume, paired, toolIds);
    prev.key = key;
    prev.nodesLen = nodes.length;
    prev.lastNode = nodes[nodes.length - 1];
    prev.opSeq = c.lastOpSeq;
    prev.stateRev = c.stateRev;
    return prev;
  }

  const paired = new Set<string>();
  const toolIds = new Set<string>();
  pairWalk(nodes, 0, paired, toolIds);
  const out: ViewPairing = {
    paired,
    toolIds,
    key,
    nodesLen: nodes.length,
    lastNode: nodes[nodes.length - 1],
    opSeq: c.lastOpSeq,
    stateRev: c.stateRev,
  };
  c.pairing = out;
  return out;
}

/** Recompute orphan/deleted for the tool nodes of exactly these call ids. */
function recheckTools(c: ViewCache, callIds: string[]): void {
  for (const cid of callIds) {
    const t = c.toolByCall.get(cid);
    if (!t || t.hidden) continue;
    const orphan = !c.visibleCalls.has(cid) || undefined;
    // A flipped visibility is a state change no watermark records (an op that
    // deleted a parent has already moved `lastOpSeq`, but a LATE-arriving
    // assistant row un-orphans an earlier result without moving either log's
    // cursor again). Consumers that cache derived data — the pairing memo, the
    // token estimate, renderContext's assembled prefix — key on `stateRev` so
    // they cannot serve a stale answer for the same stamp.
    if (!!t.orphan !== !!orphan) c.stateRev++;
    t.orphan = orphan;
    t.deleted = !!t.orphan;
  }
}

/**
 * Per-session projection cache.
 *
 * Both logs are append-only — message rows are immutable once written (a
 * "replace" is an op, not an UPDATE) and ops never rewrite — so a projection
 * is the previous projection plus whatever appeared since. Replaying from zero
 * on every render meant every turn step re-read and re-parsed the whole
 * session (SQLite rows, JSON per op, JSON per assistant tool_calls) to arrive
 * at a view that differs from the last one by a handful of nodes.
 *
 * A forked session gets a fresh id and therefore a fresh cache entry; a deleted
 * session's entry simply goes stale (ids are random, so no resurrection can
 * collide with it). One caveat by design: another process appending to the same
 * session would be picked up only for rows with higher seqs — which is exactly
 * the append-only contract, so it is correct.
 */
interface ViewCache {
  lastMsgSeq: number;
  lastOpSeq: number;
  nodes: ViewNode[];
  bySeq: Map<number, ViewNode>;
  /** tool_call ids currently visible (their assistant is not op-hidden) */
  visibleCalls: Set<string>;
  /** tool_call_id -> tool node, for orphan rechecks when a parent flips */
  toolByCall: Map<string, ViewNode>;
  /** assistant seq -> its tool_call ids (empty arrays omitted) */
  callsOf: Map<number, string[]>;
  /**
   * Bumped when a node's visibility changes without either log cursor moving
   * (a late-arriving assistant row un-orphans an earlier tool result). Every
   * cache derived from the view keys on it beside the stamp, so it can never
   * serve an answer computed for the previous visibility state.
   */
  stateRev: number;
  /**
   * Memo of the tool-call pairing pass (`pairedCallIds`): both the paired call
   * ids and the set of visible tool_call ids derived from them. Recomputed
   * every time it was asked for, by two consumers per turn step, each walk
   * O(view) — on a 21k-node session that was 3–30 ms per call.
   */
  pairing?: ViewPairing;
}
const views = new Map<string, ViewCache>();

/**
 * How many sessions keep a resident projection.
 *
 * Each entry holds every message body of that session plus four index maps, so
 * an unvisited-since-forever map is a leak that scales with how many sessions
 * the process has ever touched. Eviction is CORRECTNESS-SAFE by construction:
 * a missing entry makes `projectView` rebuild from SQLite (see the
 * `lastMsgSeq === 0` branch), so the cost of a miss is a re-read, never a wrong
 * view. The cap matches `MAX_OPEN_SESSIONS` in store/db.ts — the same number of
 * sessions that may hold an open database handle.
 */
const MAX_VIEWS = 8;

/**
 * Refcount of active turns that need their full-content projection resident.
 *
 * Recency alone protects the ACTIVE session while a turn is producing steps,
 * but it cannot protect a projection across a gap in which a dozen other
 * sessions are projected (a TUI palette preview, a gateway request): the active
 * turn would then have to rebuild its view mid-turn, which is both a re-read of
 * every body and a new array identity for anything holding the old one.
 *
 * Counted rather than a set because a host may NEST turns for one session
 * (`SessionHost.turn` wraps `runTurnCore`), mirroring the turn lock's own
 * depth count. Every acquire must be matched by a release from the same turn's
 * `finally`; `releaseModelView` drops the entry only at zero.
 */
const modelRetentions = new Map<string, number>();

/**
 * The session a host is currently working on, kept resident BETWEEN turns.
 *
 * The counted retention below protects an ACTIVE turn, but a host sits between
 * turns most of the time (an idle TUI, a `fox -c` resume), and releasing to
 * zero made the next turn's first step pay a cold rebuild of everything the
 * last one had just built: `projectView`, `viewPairing`, `estimateViewTokens`
 * and `renderContext` — measured 35 ms at 12k messages (114.6 + 9.7 + 126.9 +
 * 37.2 ms on the audit's larger box) on every turn start.
 *
 * ONE session, and it MOVES: a turn for another session takes the pin with it
 * and drops the old one right away, so a session switch still frees what it
 * must. Residency is bounded by one extra view on top of `MAX_VIEWS`, a
 * non-pinned session is still evictable, and `dropViewCache` (/reload, session
 * delete, prune, import, compaction, ctx ops) ignores the pin entirely — an
 * explicit invalidation always wins.
 */
let warmView: string | undefined;

/**
 * Pin this session's projection as the one the host is showing.
 *
 * Returns the session that WAS pinned, so a caller holding a cache derived from
 * it (renderContext's assembled history) can drop that one when the host moves
 * on. Pinning the session already pinned is a no-op.
 */
export function retainWarmModelView(sessionId: string): string | undefined {
  const prev = warmView;
  if (prev === sessionId) return prev;
  warmView = sessionId;
  // the host moved on: the old session keeps its entry only while a live turn
  // still holds a counted retention on it
  if (prev !== undefined && !modelRetentions.has(prev)) dropViewCache(prev);
  return prev;
}

/** Keep this session's projection resident for the duration of an active turn. */
export function retainModelView(sessionId: string): void {
  modelRetentions.set(sessionId, (modelRetentions.get(sessionId) ?? 0) + 1);
}

/**
 * Release one retention; the projection is dropped when the last holder ends.
 *
 * An unmatched release is a no-op: it must never evict a view some other turn
 * (or a front end) is relying on. Dropping is correctness-safe — a missing
 * entry makes `projectView` rebuild byte-identically from SQLite (see the
 * `lastMsgSeq === 0` branch).
 *
 * A release that reaches zero on the WARM session keeps the entry: the pin is
 * what the host is showing, not what the turn was doing (see warmView).
 */
export function releaseModelView(sessionId: string): void {
  const n = modelRetentions.get(sessionId);
  if (!n) return;
  if (n > 1) {
    modelRetentions.set(sessionId, n - 1);
    return;
  }
  modelRetentions.delete(sessionId);
  if (warmView === sessionId) return;
  dropViewCache(sessionId);
}

/** Drop the least-recently-used projections past the cap, never a retained one. */
function evictViews(keep: string): void {
  for (const id of [...views.keys()]) {
    if (views.size <= MAX_VIEWS) return;
    if (id === keep || id === warmView || modelRetentions.has(id)) continue;
    dropViewCache(id);
  }
}

/** Test hook: drop cached projections (a fresh FOX_AGENT_HOME reuses no ids, but be explicit). */
export function dropViewCache(sessionId?: string): void {
  if (sessionId) {
    const c = views.get(sessionId);
    if (c) dropCallCacheFor(c);
    views.delete(sessionId);
  } else {
    for (const c of views.values()) dropCallCacheFor(c);
    views.clear();
    // a whole-cache drop is a reset, so the warm pin goes with it; a per-session
    // drop deliberately leaves the pin alone (invalidating an entry is not the
    // same as the host having moved to another session)
    warmView = undefined;
  }
  // Bump the generation so cache keys in other modules (renderContext's
  // assembled-history cache is keyed off this projection's watermark and has
  // no session dimension) can never match a stale entry filed under the same
  // stamp after a view was dropped.
  viewGeneration++;
}

let viewGeneration = 0;

/** Monotonic counter bumped whenever any cached projection is dropped. */
export function currentViewGeneration(): number {
  return viewGeneration;
}

/**
 * The visible node list: replay the op log over the message log, incrementally.
 *
 * The pairing invariant is enforced on every call (not cached): a tool result
 * may only be visible if the assistant node carrying its tool_call is also
 * visible. `repairOrphans` is one linear pass and cheap next to the SQLite and
 * JSON work the cache eliminates.
 */
export function projectView(sessionId: string): ViewNode[] {
  let c = views.get(sessionId);
  if (c) {
    // refresh recency: delete+set moves the key to the end of iteration order,
    // which is what `evictViews` walks oldest-first
    views.delete(sessionId);
    views.set(sessionId, c);
  } else {
    c = {
      lastMsgSeq: 0,
      lastOpSeq: 0,
      nodes: [],
      bySeq: new Map(),
      visibleCalls: new Set(),
      toolByCall: new Map(),
      callsOf: new Map(),
      stateRev: 0,
    };
    views.set(sessionId, c);
    // a miss past the cap evicts the coldest OTHER session; the entry just
    // created is `keep` so it can never be the one dropped
    evictViews(sessionId);
  }

  // first touch of a session reads everything; later touches read only the tail
  const newMsgs =
    c.lastMsgSeq === 0
      ? allMessages(sessionId)
      : messagesAfter(sessionId, c.lastMsgSeq);
  for (const m of newMsgs) {
    const n: ViewNode = { msg: m, content: m.content, deleted: false };
    c.nodes.push(n);
    c.bySeq.set(m.seq, n);
    // incremental orphan maintenance — one arriving row at a time. The old
    // shape ran a full `repairOrphans` pass over EVERY node whenever the op
    // log had nothing new, which is the common case on a warm projection, so
    // every `projectView` call re-walked the whole session: measured 4.5 ms per
    // call at 21k nodes against 0.08 ms when the pass is skipped.
    if (m.role === "tool" && m.tool_call_id) {
      c.toolByCall.set(m.tool_call_id, n);
      // a result whose call is already visible is not an orphan; one whose
      // call arrives later is repaired by recheckTools below
      const orphan = !c.visibleCalls.has(m.tool_call_id);
      n.orphan = orphan || undefined;
      n.deleted = !!n.hidden || orphan;
    } else if (m.role === "assistant" && m.tool_calls && !n.hidden) {
      const calls = parseToolCalls(m).map((x) => x.id);
      if (calls.length) {
        c.callsOf.set(m.seq, calls);
        for (const cid of calls) c.visibleCalls.add(cid);
        // a late-arriving assistant can un-orphan a result that landed before
        // it; recheckTools bumps stateRev so derived caches see the flip
        recheckTools(c, calls);
      }
    }
    if (m.seq > c.lastMsgSeq) c.lastMsgSeq = m.seq;
  }

  const newOps =
    c.lastOpSeq === 0 ? allOps(sessionId) : opsAfter(sessionId, c.lastOpSeq);
  for (const row of newOps) {
    applyOp(c, JSON.parse(row.payload) as ViewOp, sessionId);
    if (row.seq > c.lastOpSeq) c.lastOpSeq = row.seq;
  }

  // `applyOp` and the incremental pass above both maintain orphan state, so
  // nothing is left to scan here: the projection is O(new rows).
  return c.nodes;
}

/**
 * The view's watermark: `<last message seq>:<last op seq>`. Both logs are
 * append-only and every mutation of an old node (a replace, a delete, a
 * restore) is an op, so equal stamps mean a byte-identical visible view.
 * `renderContext` uses this to reuse the whole assembled history array
 * instead of re-walking 10k memo hits on every step of a long session.
 */
export function viewStamp(sessionId: string): string {
  const c = views.get(sessionId);
  return c ? `${c.lastMsgSeq}:${c.lastOpSeq}` : "0:0";
}

/**
 * The full cache key for anything derived from the view: the watermark PLUS
 * `stateRev`. A visibility flip caused by a late-arriving row moves neither
 * cursor, so the plain stamp alone would let a memo answer with the previous
 * visibility state's result.
 */
export function viewKey(sessionId: string): string {
  const cur = viewCursor(sessionId);
  return `${cur.msgSeq}:${cur.opSeq}:${cur.stateRev}`;
}

/**
 * The projection's three cursors, for callers that extend a cached result
 * incrementally rather than keying on one opaque string: `msgSeq`/`opSeq` say
 * how much of each log has been consumed, `stateRev` whether a visibility flip
 * happened without either log moving.
 */
export function viewCursor(sessionId: string): {
  msgSeq: number;
  opSeq: number;
  stateRev: number;
} {
  const c = views.get(sessionId);
  return c
    ? { msgSeq: c.lastMsgSeq, opSeq: c.lastOpSeq, stateRev: c.stateRev }
    : { msgSeq: 0, opSeq: 0, stateRev: 0 };
}

export function visibleNodes(nodes: ViewNode[]): ViewNode[] {
  return nodes.filter((n) => !n.deleted);
}

/**
 * What a cached derivation of the view has consumed, so it can be EXTENDED
 * instead of recomputed after an append.
 *
 * A turn step appends rows every time, so a cache keyed on the view watermark
 * misses on every step and re-walked the whole history (measured 27–40 ms at
 * 12k messages). When the derivation is a fold over the visible nodes in order
 * — the assembled history, the token estimate — the new tail can simply be
 * appended, provided nothing already consumed can have changed.
 */
export interface ViewPrefix {
  /** how many leading nodes the derivation has folded in */
  nodesLen: number;
  /** identity of the node at nodesLen-1: the projection must still be a prefix */
  lastNode: ViewNode | undefined;
  /** log cursors at the time the derivation was last extended */
  opSeq: number;
  stateRev: number;
  /** size of the pairing's `toolIds` when it was last folded */
  toolIdsSize: number;
}

/**
 * Could appending new nodes change how an ALREADY-folded node reads?
 *
 * Only through pairing: an assistant row whose calls were unpaired becomes
 * paired when a result lands, and a pair requires the result to IMMEDIATELY
 * follow the call (skipping deleted and storage-only rows) — so the one
 * candidate is the last eligible node the prefix consumed. Everything else a
 * new row could touch (a replaced body, a hidden node, a restored node) moves
 * `opSeq` or `stateRev`, which {@link viewExtendable} checks separately.
 */
function prefixGainedPairing(
  nodes: ViewNode[],
  nodesLen: number,
  prevToolCount: number,
  toolIds: Set<string>,
): boolean {
  if (toolIds.size === prevToolCount) return false;
  let i = nodesLen - 1;
  while (i >= 0) {
    const n = nodes[i]!;
    if (!n.deleted && n.msg.role !== "think" && n.msg.role !== "system") break;
    i--;
  }
  if (i < 0) return false;
  const n = nodes[i]!;
  if (n.msg.role !== "assistant" || !n.msg.tool_calls) return false;
  return parseToolCalls(n.msg).some((c) => toolIds.has(c.id));
}

/**
 * True when a derivation folded up to `prev` can absorb the rows appended since
 * instead of being recomputed.
 *
 * The caller has already projected the view; this reads the resident cache for
 * the current cursors. `prev.nodesLen > nodes.length` means the projection was
 * rebuilt smaller (an eviction, a prune), so the prefix is gone and a recompute
 * is required.
 */
export function viewExtendable(sessionId: string, prev: ViewPrefix): boolean {
  const c = views.get(sessionId);
  if (!c) return false;
  if (prev.nodesLen < 0 || prev.nodesLen > c.nodes.length) return false;
  if (prev.opSeq !== c.lastOpSeq || prev.stateRev !== c.stateRev) return false;
  if (prev.nodesLen > 0 && c.nodes[prev.nodesLen - 1] !== prev.lastNode)
    return false;
  const { toolIds } = viewPairing(sessionId);
  if (toolIds.size < prev.toolIdsSize) return false;
  return !prefixGainedPairing(c.nodes, prev.nodesLen, prev.toolIdsSize, toolIds);
}
