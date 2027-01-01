/**
 * Media offloading: binary payloads live in `media_blobs`, message rows carry refs.
 *
 * Why: a tool result's base64 (13MB for a 10MB read) used to be stored INLINE in
 * `messages.media`, so every full-row query, view projection and render cache
 * dragged the payload through SQLite and pinned it in the heap for the whole
 * session. Now the bytes are written ONCE, keyed by the SHA-256 of the raw
 * data (identical attachments dedupe), and the message row keeps only
 * `{mimeType, ref, bytes, filename}` — a few dozen bytes. Hydration is
 * request-scoped: `hydrateMessagesMedia` runs at the provider boundary, so the
 * base64 exists only while one request is being built, and the render cache
 * retains refs, not payloads (opencode's `media_blob` pattern, pi-mono's
 * file-backed cap, adapted to fox-agent's append-only session db).
 *
 * Sessions written before this table existed still carry inline `data`;
 * hydrate treats those as a pass-through, so old transcripts need no migration.
 */
import { createHash } from "node:crypto";
import { prep, sessionDb } from "./db.ts";
import type { ChatMessage, MediaPart } from "../providers/types.ts";
import { shrinkImage } from "../core/image.ts";

/** Move each part's inline base64 into `media_blobs`, returning ref-only parts. */
export function externalizeMedia(
  sessionId: string,
  media: MediaPart[],
): MediaPart[] {
  const d = sessionDb(sessionId);
  const put = prep(
    d,
    "INSERT OR IGNORE INTO media_blobs (hash, mime, bytes, data) VALUES (?, ?, ?, ?)",
  );
  return media.map((p) => {
    if (p.data === undefined || p.ref !== undefined) return p; // already offloaded / external
    const raw = Buffer.from(p.data, "base64");
    const ref = createHash("sha256").update(raw).digest("hex");
    put.run(ref, p.mimeType, raw.byteLength, raw);
    const { data: _dropped, ...rest } = p;
    return { ...rest, ref, bytes: raw.byteLength };
  });
}

/** Restore base64 for ref parts; inline parts pass through untouched. */
export function hydrateMediaParts(
  sessionId: string,
  media: MediaPart[],
): MediaPart[] {
  const d = sessionDb(sessionId);
  const get = prep(d, "SELECT data FROM media_blobs WHERE hash = ?");
  return media.map((p) => {
    if (p.data !== undefined || p.ref === undefined) return p;
    const data = cachedBase64(p.ref, () => {
      const row = get.get(p.ref!) as { data: Buffer | Uint8Array } | undefined;
      // A missing blob means corruption, not a lost upload: the row was written
      // before the message that names it. Degrade to empty bytes rather than
      // failing the whole request — the tool's text note still describes the
      // attachment.
      return row
        ? Buffer.isBuffer(row.data)
          ? row.data
          : Buffer.from(row.data)
        : Buffer.alloc(0);
    });
    return { ...p, data };
  });
}

/**
 * Hydrated base64, cached by blob ref. Refs are content-addressed (sha256 of
 * the raw bytes), so a hit is always correct and entries never go stale.
 *
 * Without this, EVERY provider call re-encoded every visible blob from its
 * SQLite bytes — megabytes of fresh large strings per call in a media-heavy
 * session. That churn is what grew the heap arena hundreds of MB while
 * heapUsed stayed flat (freed large-string pages the allocator would not
 * return): a 41-blob session re-hydrating ~10 calls/min climbed past 1GB,
 * while media-free sessions with 4× the cumulative tokens sat at 242MB. One
 * permanent copy per unique blob replaces per-call re-creation; the render
 * cache still holds refs only, so projections stay light.
 */
const hydratedCache = new Map<string, string>();
let hydratedBytes = 0;
const HYDRATED_CACHE_MAX_BYTES = 256 * 1024 * 1024;

function cachedBase64(ref: string, load: () => Buffer): string {
  const hit = hydratedCache.get(ref);
  if (hit !== undefined) {
    // LRU touch: delete+set moves the entry to the end of iteration order
    hydratedCache.delete(ref);
    hydratedCache.set(ref, hit);
    return hit;
  }
  const b64 = load().toString("base64");
  hydratedCache.set(ref, b64);
  hydratedBytes += b64.length;
  while (hydratedBytes > HYDRATED_CACHE_MAX_BYTES && hydratedCache.size > 1) {
    const oldest = hydratedCache.keys().next().value!;
    hydratedBytes -= hydratedCache.get(oldest)!.length;
    hydratedCache.delete(oldest);
  }
  return b64;
}

/**
 * Hydrate the media refs of one request's message list, right before provider
 * conversion. Messages without media are returned by reference (no copy);
 * only media-carrying tool messages get fresh, fully-hydrated objects, so the
 * base64 never enters the render cache that produced the refs.
 */
export function hydrateMessagesMedia(
  sessionId: string,
  messages: ChatMessage[],
): ChatMessage[] {
  if (
    !messages.some((m) =>
      m.media?.some((p) => p.data === undefined && p.ref !== undefined),
    )
  )
    return messages;
  return messages.map((m) =>
    m.media?.length
      ? { ...m, media: hydrateMediaParts(sessionId, m.media) }
      : m,
  );
}

/**
 * Wire-shrunk copies, keyed by blob ref (or by the base64 of an inline
 * pre-offload part, which shares the same content-addressed idea).
 *
 * Two layers, for two different costs. In memory a Promise is cached, so
 * concurrent callers in one step share one encode; ACROSS PROCESSES the result
 * is cached in the session db, because the encode is the expensive part
 * (measured ~300ms per screenshot, 32s for a 106-image session) and a restart
 * must not pay it again — every `fox` would otherwise stall before its first
 * request. A failed encode resolves to the original part and is remembered, so
 * an unreadable image is not retried on every turn.
 *
 * The db copy is derived data: deleting `media_wire` costs time, never
 * information.
 */
const wireCache = new Map<string, Promise<MediaPart>>();
let wireBytes = 0;
/** Bounded like the hydration cache: the db is the real store, so an eviction
 *  only costs one query. */
const WIRE_CACHE_MAX_BYTES = 128 * 1024 * 1024;

/**
 * Identity of a wire copy: the transform version, the source type and the
 * source's content address. Exported so a test can seed the cache and prove the
 * read path does not re-encode; bump `WIRE_VERSION` when `shrinkImage`'s
 * output changes, or stale copies will be served forever.
 */
export function wireBlobKey(mimeType: string, ref: string): string {
  return `${WIRE_VERSION}|${mimeType}|${ref}`;
}
const WIRE_VERSION = "w1";

function partKey(p: MediaPart): string {
  if (p.ref) return wireBlobKey(p.mimeType, p.ref);
  return wireBlobKey(
    p.mimeType,
    createHash("sha256")
      .update(p.data ?? "")
      .digest("hex"),
  );
}

function rememberWire(key: string, job: Promise<MediaPart>): void {
  wireCache.set(key, job);
  void job
    .then((part) => {
      wireBytes += part.data?.length ?? 0;
      while (wireBytes > WIRE_CACHE_MAX_BYTES && wireCache.size > 1) {
        const oldest = wireCache.keys().next().value!;
        const evicted = wireCache.get(oldest);
        wireCache.delete(oldest);
        if (evicted)
          void evicted.then(
            (q) =>
              void (wireBytes = Math.max(0, wireBytes - (q.data?.length ?? 0))),
          );
      }
    })
    .catch(() => {});
}

/** Shrink one part for the request, falling back to the part itself. */
function wirePart(sessionId: string, p: MediaPart): Promise<MediaPart> {
  // Nothing to shrink: not an image, or already WebP (see core/image.ts for
  // why GIF is excluded — it may be animated, and re-encoding would drop it).
  if (p.mimeType !== "image/png" && p.mimeType !== "image/jpeg")
    return Promise.resolve(p);
  const key = partKey(p);
  const hit = wireCache.get(key);
  if (hit) return hit;
  const job = (async (): Promise<MediaPart> => {
    const data = p.data ?? "";
    if (!data) return p;
    try {
      const d = sessionDb(sessionId);
      const row = prep(
        d,
        "SELECT mime, data FROM media_wire WHERE key = ?",
      ).get(key) as { mime: string; data: Uint8Array } | undefined;
      // A cache hit is a hit: the stored copy is exactly what this encode
      // would have produced (the key names the transform version).
      if (row)
        return {
          ...p,
          mimeType: row.mime,
          data: Buffer.from(row.data).toString("base64"),
        };
      const shrunk = await shrinkImage(Buffer.from(data, "base64"), p.mimeType);
      if (!shrunk) return p;
      const raw = Buffer.from(shrunk.data, "base64");
      prep(
        d,
        "INSERT OR REPLACE INTO media_wire (key, mime, bytes, data, created_at) VALUES (?, ?, ?, ?, ?)",
      ).run(key, shrunk.mimeType, raw.byteLength, raw, Date.now());
      // The stored part keeps its own mimeType and bytes — only this copy says
      // WebP.
      return { ...p, mimeType: shrunk.mimeType, data: shrunk.data };
    } catch {
      // A cache or db failure must never cost the request: send the original.
      return p;
    }
  })();
  rememberWire(key, job);
  return job;
}

/**
 * Hydrate AND shrink one request's media, in place of `hydrateMessagesMedia` at
 * the provider boundary. Lets a long screenshot-heavy session stay under the
 * endpoint's request-body cap instead of dying with a 413.
 *
 * `enabled` false is the escape hatch (`mediaWebp = false` in config) for an
 * endpoint that does not accept `image/webp`: it falls back to plain hydration,
 * i.e. the pre-existing behaviour, so the switch can only ever add the
 * transcode, never lose it.
 */
export async function prepareMessagesMedia(
  sessionId: string,
  messages: ChatMessage[],
  enabled: boolean,
): Promise<ChatMessage[]> {
  const withMedia = hydrateMessagesMedia(sessionId, messages);
  if (!enabled) return withMedia;
  const need = withMedia.some((m) =>
    m.media?.some(
      (p) => p.mimeType === "image/png" || p.mimeType === "image/jpeg",
    ),
  );
  if (!need) return withMedia;
  return await Promise.all(
    withMedia.map(async (m) =>
      m.media?.length
        ? {
            ...m,
            media: await Promise.all(
              m.media.map((p) => wirePart(sessionId, p)),
            ),
          }
        : m,
    ),
  );
}
