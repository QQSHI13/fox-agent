import {
  allOps,
  messageIndexRows,
  messageIndexRowsAfter,
  opsAfter,
  type DeleteOp,
  type MessageIndexRow,
  type ReplaceOp,
  type RestoreOp,
  type Role,
  type ViewOp,
} from "../store/db.ts";

/**
 * A message as the transcript displays it, carrying no body.
 *
 * Every field is presentation metadata: the view `projectView` would produce,
 * minus `content`. Callers that need the text (opening a collapsed row, a
 * reveal of the stored original) fetch that one message on demand; the settled
 * history never has to be hydrated to be laid out.
 */
export interface DisplayNode {
  seq: number;
  role: Role;
  tool_call_id: string | null;
  /** Parsed `tool_calls` ids — display never needs the names or arguments. */
  callIds: string[];
  /** Stored content length in characters (SQLite LENGTH), not post-replace. */
  contentLen: number;
  failed: boolean;
  deleted: boolean;
  /** set by a delete op, cleared by restore — the sticky half of `deleted` */
  hidden?: boolean;
  orphan?: boolean;
  summary?: string;
  /** set by a harness-derived replace op; absent for a ctx-authored edit */
  replaceVersion?: number;
  /**
   * Op seq of the latest `replace` of ANY kind (harness or ctx). Unlike
   * `replaceVersion` — which is only set for harness-derived replaces and so
   * cannot tell a ctx edit from an untouched node — this changes on every
   * content edit, so the transcript's cache signature busts and the node
   * re-renders with its new text.
   */
  contentRev?: number;
}

/**
 * Only the `id` of each tool call, and only from a well-formed array.
 *
 * `projectView` parses the full `{ id, name, arguments }` because the request
 * needs all three. A display node needs the ids solely to answer "is this tool
 * result orphaned", so the parse is deliberately narrower: anything that is not
 * a JSON array of objects with a string `id` contributes nothing, which is the
 * same answer `parseToolCalls` reaches for a malformed row (it returns []).
 */
function parseCallIds(raw: string | null): string[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const ids: string[] = [];
  for (const c of parsed) {
    if (
      c &&
      typeof c === "object" &&
      typeof (c as { id?: unknown }).id === "string"
    ) {
      ids.push((c as { id: string }).id);
    }
  }
  return ids;
}

function nodeFromRow(m: MessageIndexRow): DisplayNode {
  return {
    seq: m.seq,
    role: m.role,
    tool_call_id: m.tool_call_id,
    callIds: m.role === "assistant" ? parseCallIds(m.tool_calls) : [],
    contentLen: m.content_len,
    failed: m.has_error !== 0,
    deleted: false,
  };
}

function applyOp(c: DisplayCache, op: ViewOp, opSeq: number): void {
  if (op.kind === "replace") {
    const { id, version } = op as ReplaceOp;
    const n = c.bySeq.get(id);
    if (n) {
      n.replaceVersion = version;
      n.contentRev = opSeq;
    }
  } else if (op.kind === "restore") {
    const { ids } = op as RestoreOp;
    for (const id of ids) {
      const n = c.bySeq.get(id);
      if (!n) continue;
      n.hidden = false;
      n.summary = undefined;
      n.deleted = !!n.orphan;
      // restore undoes a harness-derived presentation truncation too (the
      // marker's "ctx restore" promise): clear the excerpt flag so the node
      // is not shown as "model saw an excerpt".
      if (n.replaceVersion !== undefined) {
        n.replaceVersion = undefined;
        n.contentRev = opSeq;
      }
      const calls = c.callsOf.get(n.seq);
      if (calls) {
        for (const cid of calls) c.visibleCalls.add(cid);
        recheckTools(c, calls);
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
      if (summary && first) {
        n.summary = summary;
        first = false;
      }
      const calls = c.callsOf.get(n.seq);
      if (calls) {
        for (const cid of calls) c.visibleCalls.delete(cid);
        recheckTools(c, calls);
      }
    }
  }
}

/** Recompute orphan/deleted for the tool nodes of exactly these call ids. */
function recheckTools(c: DisplayCache, callIds: string[]): void {
  for (const cid of callIds) {
    const t = c.toolByCall.get(cid);
    if (!t || t.hidden) continue;
    const orphan = !c.visibleCalls.has(cid) || undefined;
    // a flipped visibility moves neither log cursor (see ViewCache.stateRev)
    if (!!t.orphan !== !!orphan) c.stateRev++;
    t.orphan = orphan;
    t.deleted = !!t.orphan;
  }
}

/**
 * Per-session display cache.
 */
interface DisplayCache {
  lastMsgSeq: number;
  lastOpSeq: number;
  nodes: DisplayNode[];
  bySeq: Map<number, DisplayNode>;
  visibleCalls: Set<string>;
  toolByCall: Map<string, DisplayNode>;
  callsOf: Map<number, string[]>;
  /** bumped when a node's visibility flips without either log cursor moving */
  stateRev: number;
}
const displays = new Map<string, DisplayCache>();

/**
 * How many sessions keep a resident display projection.
 *
 * A display entry holds no bodies, so its footprint is a fraction of the full
 * view's. The cap still mirrors `MAX_VIEWS` rather than growing unbounded:
 * correctness does not depend on residency (a miss rebuilds from the metadata
 * index), so there is no reason to trade memory for nothing.
 */
const MAX_DISPLAYS = 8;

/** Drop the least-recently-used projections past the cap. */
function evictDisplays(keep: string): void {
  for (const id of [...displays.keys()]) {
    if (displays.size <= MAX_DISPLAYS) return;
    if (id === keep) continue;
    displays.delete(id);
    replaceMaps.delete(id);
  }
}

/** Test hook: drop cached display projections (a miss is always a safe rebuild). */
export function dropDisplayCache(sessionId?: string): void {
  if (sessionId) {
    displays.delete(sessionId);
    replaceMaps.delete(sessionId);
  } else {
    displays.clear();
    replaceMaps.clear();
  }
}

/** Cached latest-`replace` content per seq, per session. */
const replaceMaps = new Map<
  string,
  { opSeq: number; map: Map<number, string> }
>();

/**
 * The projected text of every replaced node: seq -> the newest `replace`
 * content. The transcript renders THIS, not the immutable stored row, so a
 * compaction summary or a ctx edit is visible instead of the node's original
 * words.
 *
 * Cached on the OP cursor alone — not on `displayStamp`. Only ops can change
 * this map, and a message append (the change that happens between almost every
 * two renders a turn produces) moves the message half of that stamp and nothing
 * else, so keying on the whole watermark re-walked and re-parsed the entire op
 * log to rebuild an identical map: measured 8.88 ms at 1200 ops after ONE
 * appended message. The op tail is now replayed with `opsAfter`, the same
 * incremental pattern `projectDisplay` uses.
 */
export function replacedContent(sessionId: string): Map<number, string> {
  projectDisplay(sessionId); // warm the watermark (a no-op walk when nothing new)
  const opSeq = displayCursor(sessionId).opSeq;
  const cached = replaceMaps.get(sessionId);
  if (cached && cached.opSeq === opSeq) return cached.map;
  // a cursor that went BACKWARDS means the op log was reset under the cache
  // (prune bakes and deletes rows): start over rather than extend a map built
  // from ops that no longer exist
  const extend = cached !== undefined && cached.opSeq < opSeq;
  const map = extend ? cached.map : new Map<number, string>();
  const ops =
    extend && cached.opSeq > 0
      ? opsAfter(sessionId, cached.opSeq)
      : allOps(sessionId);
  for (const op of ops) {
    try {
      const p = JSON.parse(op.payload) as {
        kind?: string;
        id?: number;
        content?: string;
        version?: number;
        ids?: number[];
      };
      if (p.kind === "replace" && typeof p.id === "number")
        map.set(p.id, p.content ?? "");
      else if (p.kind === "restore" && Array.isArray(p.ids)) {
        // A restore of a harness-derived presentation truncation brings the
        // original back (projectView resets content for it); drop the map
        // entry so the transcript shows the stored row again. A restored
        // ctx-authored edit stays an explicit replacement.
        for (const id of p.ids) {
          if (map.has(id)) map.delete(id);
        }
      }
    } catch {
      /* skip a malformed op rather than fail the whole render */
    }
  }
  replaceMaps.set(sessionId, { opSeq, map });
  return map;
}

/**
 * The display projection: the view's visibility state over metadata-only rows.
 *
 * Replay follows `projectView` exactly — append-only message log, then the op
 * log applied incrementally — but every read is a metadata index read, so a
 * cold build never touches a message body. A forked session has a fresh id and
 * a fresh entry; an evicted entry rebuilds identically from SQLite.
 */
export function projectDisplay(sessionId: string): DisplayNode[] {
  let c = displays.get(sessionId);
  if (c) {
    displays.delete(sessionId);
    displays.set(sessionId, c);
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
    displays.set(sessionId, c);
    evictDisplays(sessionId);
  }

  const newMsgs =
    c.lastMsgSeq === 0
      ? messageIndexRows(sessionId)
      : messageIndexRowsAfter(sessionId, c.lastMsgSeq);
  for (const row of newMsgs) {
    const n = nodeFromRow(row);
    c.nodes.push(n);
    c.bySeq.set(n.seq, n);
    // incremental orphan maintenance, one arriving row at a time — mirroring
    // projectView. A full pass over every node whenever the op log had nothing
    // new (the common case) made every call O(view): the same 4.5 ms-vs-0.08 ms
    // regression the view carried.
    if (n.role === "tool" && n.tool_call_id) {
      c.toolByCall.set(n.tool_call_id, n);
      const orphan = !c.visibleCalls.has(n.tool_call_id);
      n.orphan = orphan || undefined;
      n.deleted = !!n.hidden || orphan;
    } else if (n.role === "assistant" && n.callIds.length && !n.hidden) {
      c.callsOf.set(n.seq, [...n.callIds]);
      for (const cid of n.callIds) c.visibleCalls.add(cid);
      // a late-arriving assistant can un-orphan a result that landed before it
      recheckTools(c, n.callIds);
    }
    if (n.seq > c.lastMsgSeq) c.lastMsgSeq = n.seq;
  }

  const newOps =
    c.lastOpSeq === 0 ? allOps(sessionId) : opsAfter(sessionId, c.lastOpSeq);
  for (const row of newOps) {
    applyOp(c, JSON.parse(row.payload) as ViewOp, row.seq);
    if (row.seq > c.lastOpSeq) c.lastOpSeq = row.seq;
  }

  // `applyOp` and the incremental pass above both maintain orphan state, so
  // nothing is left to scan here.
  return c.nodes;
}

/**
 * The display's watermark: `<last message seq>:<last op seq>`.
 *
 * Same contract as `viewStamp`: both logs are append-only and every mutation of
 * an old node is an op, so equal stamps mean an identical projection.
 */
export function displayStamp(sessionId: string): string {
  const c = displays.get(sessionId);
  return c ? `${c.lastMsgSeq}:${c.lastOpSeq}` : "0:0";
}

/**
 * The full cache key for a display projection: the watermark PLUS `stateRev`.
 *
 * Same contract as `viewKey`: a visibility flip caused by a late-arriving row
 * moves neither cursor, so a consumer keyed on the plain stamp alone would miss
 * it. `VirtualTranscript` uses this to skip a rebuild when the projection has
 * not moved at all.
 */
export function displayKey(sessionId: string): string {
  const cur = displayCursor(sessionId);
  return `${cur.msgSeq}:${cur.opSeq}:${cur.stateRev}`;
}

/**
 * The projection's three cursors, for a consumer that wants to distinguish
 * "nothing moved" from "rows were appended" (see `VirtualTranscript.refresh`).
 */
export function displayCursor(sessionId: string): {
  msgSeq: number;
  opSeq: number;
  stateRev: number;
} {
  const c = displays.get(sessionId);
  return c
    ? { msgSeq: c.lastMsgSeq, opSeq: c.lastOpSeq, stateRev: c.stateRev }
    : { msgSeq: 0, opSeq: 0, stateRev: 0 };
}

/**
 * Advance the resident projection from the logs, then return its watermark.
 *
 * A cached projection's `displayStamp` does NOT move when rows land; it only
 * moves after `projectDisplay` replays them. Pollers (the read-only mirror) must
 * use this, not a cached-stamp-first read, or they freeze on history.
 */
export function pollDisplayStamp(sessionId: string): string {
  projectDisplay(sessionId);
  return displayStamp(sessionId);
}
