/**
 * Transcript projection for the web gateway.
 *
 * Reads `projectView` (the SAME cached view the model and TUI read — context
 * surgery, replaces and deletes included, not raw `SELECT *` rows) and pairs
 * tool results with their requesting tool call so a card knows its name and
 * arguments on replay, not just in live streaming.
 *
 * Binary media is NEVER inlined into JSON: rows carry `{ref, mimeType, bytes}`
 * and the browser fetches `/api/media/<sessionId>/<ref>` (cached by hash).
 */
import { projectView, parseToolCalls, viewStamp } from "../context/view.ts";
import type { ViewNode } from "../context/view.ts";
import { getMessage, getSession, prep, sessionDb, type MessageRow } from "../store/db.ts";
import type { MediaPart } from "../providers/types.ts";

export interface WireMedia {
  mimeType: string;
  ref?: string;
  bytes?: number;
  filename?: string;
}

export interface WireNode {
  seq: number;
  role: string;
  /** View-level text (empty when deleted and not requested). */
  text: string;
  /** Original stored text when a replace op changed it (for "reveal original"). */
  original?: string;
  replaced?: boolean;
  deleted?: boolean;
  summary?: string;
  failed?: boolean;
  error?: string | null;
  createdAt?: number;
  calls?: { id: string; name: string; args: string }[];
  toolCallId?: string;
  toolName?: string;
  toolArgs?: string;
  media?: WireMedia[];
}

export interface TranscriptPage {
  messages: WireNode[];
  /** True when older rows exist before `messages[0]`. */
  hasMore: boolean;
  /** Oldest seq in `messages`, or 0 for an empty page (pass as `before` to page back). */
  oldestSeq: number;
  /** Highest message seq seen in the view (including hidden rows). */
  maxSeq: number;
  /** Watermark `<lastMsgSeq>:<lastOpSeq>` — changes iff the visible view changed. */
  stamp: string;
  visibleCount: number;
  hiddenCount: number;
}

function mediaMeta(raw: string | null): WireMedia[] | undefined {
  if (!raw) return undefined;
  try {
    const arr = JSON.parse(raw) as MediaPart[];
    if (!Array.isArray(arr)) return undefined;
    return arr.map((m) => ({
      mimeType: m.mimeType,
      ref: m.ref,
      bytes: m.bytes,
      filename: m.filename,
    }));
  } catch {
    return undefined;
  }
}

function toWire(n: ViewNode, callInfo: Map<string, { name: string; args: string }>, includeHidden: boolean): WireNode | null {
  const m: MessageRow = n.msg;
  if (m.role === "system") return null;
  if (n.deleted && !includeHidden) return null;

  const base: WireNode = {
    seq: m.seq,
    role: m.role,
    text: n.deleted ? "" : n.content,
    createdAt: m.created_at,
  };
  if (n.deleted) {
    base.deleted = true;
    if (n.summary) base.summary = n.summary;
    return base;
  }
  if (n.replaceVersion !== undefined || n.content !== m.content) {
    base.replaced = true;
    base.original = m.content;
  }
  if (m.error) {
    base.failed = true;
    base.error = m.error;
  }
  if (m.role === "assistant" && m.tool_calls) {
    const calls = parseToolCalls(m);
    base.calls = calls.map((c) => {
      callInfo.set(c.id, { name: c.name, args: c.arguments });
      return { id: c.id, name: c.name, args: c.arguments };
    });
  }
  if (m.role === "tool" && m.tool_call_id) {
    base.toolCallId = m.tool_call_id;
    const info = callInfo.get(m.tool_call_id);
    if (info) {
      base.toolName = info.name;
      base.toolArgs = info.args;
    }
    const media = mediaMeta(m.media);
    if (media?.length) base.media = media;
  }
  const userMedia = m.role === "user" ? mediaMeta(m.media) : undefined;
  if (userMedia?.length) base.media = userMedia;
  return base;
}

/**
 * One page of the visible transcript, newest-first window returned in
 * ascending `seq` order. `before` (exclusive) pages toward older messages;
 * `limit` caps the page size (default 120, max 500).
 */
const EMPTY_PAGE: TranscriptPage = {
  messages: [],
  hasMore: false,
  oldestSeq: 0,
  maxSeq: 0,
  stamp: "0:0",
  visibleCount: 0,
  hiddenCount: 0,
};

/**
 * The transcript's watermark for a session, without building a page.
 *
 * `includeHidden` is part of the stamp because a hidden-row toggle changes
 * which rows a page returns; a consumer that only needs "did the view move"
 * (the gateway's storeChanged event) reads this instead of building a page and
 * throwing it away — that was 10 ms per store change on a 12k-message session.
 */
export function transcriptStamp(sessionId: string, includeHidden: boolean): string {
  return `${viewStamp(sessionId)}:${includeHidden ? 1 : 0}`;
}

export function transcriptPage(
  sessionId: string,
  opts: { before?: number; limit?: number; includeHidden?: boolean; stampOnly?: string } = {},
): TranscriptPage {
  // An unknown id must not reach projectView/sessionDb: opening the db CREATES
  // an empty session file on disk, so every bogus id left an orphan .db.
  if (!getSession(sessionId)) return { ...EMPTY_PAGE };
  const all = projectView(sessionId);
  const stamp = `${viewStamp(sessionId)}:${opts.includeHidden ? 1 : 0}`;

  // Counts and `oldestSeq` are cheap: one pass of two comparisons per node, no
  // allocations. Everything expensive below (toWire per node, string copies,
  // media JSON) is skipped entirely for a stamp-only probe — the web UI asks
  // for the stamp on every store change, and building the whole wire page to
  // read it cost ~10 ms on a 12k-message session.
  let maxSeq = 0;
  let visibleCount = 0;
  let hiddenCount = 0;
  let oldestSeq = 0;
  for (const n of all) {
    if (n.msg.seq > maxSeq) maxSeq = n.msg.seq;
    if (n.deleted) hiddenCount++;
    else visibleCount++;
    if (
      oldestSeq === 0 &&
      n.msg.role !== "system" &&
      (opts.includeHidden || !n.deleted)
    )
      oldestSeq = n.msg.seq;
  }

  if (opts.stampOnly !== undefined && opts.stampOnly === stamp) {
    return {
      messages: [],
      hasMore: false,
      oldestSeq,
      maxSeq,
      stamp,
      visibleCount,
      hiddenCount,
    };
  }

  // Number.isFinite: `Math.floor(NaN)` is NaN, `Math.max(1, NaN)` is NaN, and
  // `slice(-NaN)` is `slice(0)` — an unlimited whole transcript past the cap.
  const asked = Number.isFinite(opts.limit) ? Math.floor(opts.limit!) : 120;
  const limit = Math.min(500, Math.max(1, asked));

  // Walk BACKWARDS from the tail to pick the page, instead of mapping every
  // node in history and slicing: the page is `limit` rows at the end, so the
  // work is O(limit) rather than O(history). `hasMore` is one more matching
  // row before the page's first entry.
  const picked: number[] = [];
  let hasMore = false;
  for (let i = all.length - 1; i >= 0; i--) {
    const n = all[i]!;
    if (opts.before !== undefined && n.msg.seq >= opts.before) continue;
    if (n.msg.role === "system") continue;
    if (n.deleted && !opts.includeHidden) continue;
    if (picked.length < limit) picked.push(i);
    else {
      hasMore = true;
      break;
    }
  }
  picked.reverse();

  // Tool cards resolve their name/args from the assistant call they answer.
  // The owning assistant normally sits immediately before its batch, so a
  // short backward scan finds it; a miss (a genuinely unpaired result) is
  // memoized so repeated lookups do not rescan.
  const callInfo = new Map<string, { name: string; args: string } | null>();
  const resolveCall = (id: string, from: number): void => {
    if (callInfo.has(id)) return;
    callInfo.set(id, null);
    for (let i = from - 1; i >= 0; i--) {
      const n = all[i]!;
      if (n.msg.role !== "assistant" || !n.msg.tool_calls) continue;
      for (const c of parseToolCalls(n.msg)) {
        if (c.id === id) {
          callInfo.set(id, { name: c.name, args: c.arguments });
          return;
        }
      }
    }
  };

  const page: WireNode[] = [];
  for (const idx of picked) {
    const n = all[idx]!;
    if (n.msg.role === "tool" && n.msg.tool_call_id && !n.deleted)
      resolveCall(n.msg.tool_call_id, idx);
    const w = toWire(
      n,
      callInfo as Map<string, { name: string; args: string }>,
      opts.includeHidden === true,
    );
    if (w) page.push(w);
  }
  return {
    messages: page,
    hasMore,
    oldestSeq: page.length ? page[0]!.seq : 0,
    maxSeq,
    stamp,
    visibleCount,
    hiddenCount,
  };
}

/** Resolve a stored media blob ref to raw bytes for HTTP serving. */
export function mediaBlob(
  sessionId: string,
  ref: string,
): { mime: string; data: Buffer } | null {
  if (!/^[a-f0-9]{64}$/.test(ref)) return null;
  // Reading an unknown session must not CREATE its sqlite file: sessionDb()
  // opens (creating) the db, so every bogus id left an orphan .db on disk.
  if (!getSession(sessionId)) return null;
  const row = prep(
    sessionDb(sessionId),
    "SELECT mime, data FROM media_blobs WHERE hash = ?",
  ).get(ref) as { mime: string; data: Uint8Array } | undefined;
  if (!row) return null;
  return { mime: row.mime, data: Buffer.from(row.data) };
}

export function messageTextAt(sessionId: string, seq: number): string {
  return getMessage(sessionId, seq)?.content ?? "";
}


