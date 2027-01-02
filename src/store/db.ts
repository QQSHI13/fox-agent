import { Database } from "bun:sqlite";
import { existsSync, rmSync } from "node:fs";
import { chatModeOf, type ChatMode } from "../core/modes.ts";
import {
  ensureLayout,
  agentHome,
  indexDbPath,
  sessionDbPath,
} from "../core/paths.ts";

export type Role = "system" | "user" | "assistant" | "tool" | "think";

export interface SessionRow {
  id: string;
  /** "work" (full harness) or "chat" (read-only tools) — see core/modes.ts. */
  mode: ChatMode;
  cwd: string;
  model: string;
  /**
   * Which profile/preset that model belongs to (the provider identity, not the
   * wire format). A session's model is per-session, so resuming one must route
   * to the endpoint the model lives on — the bare model id cannot say that.
   * NULL for sessions written before this column existed: they keep using
   * whatever endpoint the config names.
   */
  provider: string | null;
  title: string | null;
  created_at: number;
  /**
   * Last append to the session's log. Maintained by `appendMessage` since the
   * index was introduced, but for a long time nothing read it: every listing
   * query ordered by and projected `created_at`, so `/sessions` and `fox -c`
   * ranked by *birth* order. A session created this morning and worked in all
   * day sorted below one created five minutes ago and never used, which is the
   * opposite of what "latest" means to anyone picking from the list.
   */
  updated_at: number;
  /**
   * Running provider-reported token totals, maintained by `recordUsage`. NULL
   * means "written before this column existed — not yet backfilled", which is
   * what lets a listing tell a legacy row apart from a genuinely unused session
   * without opening every session file.
   */
  prompt_tokens: number | null;
  completion_tokens: number | null;
  /**
   * Running total of input *read* from the provider's prefix cache, same
   * lifecycle as the two above and therefore the same NULL-means-unbackfilled
   * rule. `cached_tokens / prompt_tokens` on this row is the session's hit rate
   * — kept here so `/usage` and the status bar can answer it without opening
   * the session file.
   */
  cached_tokens: number | null;
  /**
   * Snippet of the last user/assistant text message, maintained by
   * `appendMessage` so pickers can show a preview without opening session
   * files. NULL means "written before this column existed — not yet
   * backfilled"; "" means backfilled and there was nothing to show.
   */
  preview: string | null;
}

export interface MessageRow {
  id: string;
  seq: number;
  session_id: string;
  parent_id: string | null;
  role: Role;
  content: string;
  tool_calls: string | null; // JSON: [{id, name, arguments}]
  tool_call_id: string | null;
  /** JSON: MediaPart[] — binary attachments (image/audio/video) on a tool result */
  media: string | null;
  tokens: number;
  error: string | null;
  created_at: number;
}

/**
 * What the display projection needs from a message, and nothing more.
 *
 * `content_len` replaces the body: SQLite computes the length while scanning,
 * so a long settled history can be indexed without ever deserializing its
 * text. `has_error` is a 0/1 flag for the same reason — the error string is
 * never part of a display node.
 */
export interface MessageIndexRow {
  seq: number;
  role: Role;
  tool_calls: string | null;
  tool_call_id: string | null;
  has_error: number;
  content_len: number;
}

export interface OpRow {
  seq: number;
  session_id: string;
  kind: "delete" | "replace" | "restore";
  payload: string; // JSON
  created_at: number;
}

// ---- view ops (context surgery) ----

export interface DeleteOp {
  kind: "delete";
  ids: number[]; // message seqs
  summary?: string;
}
export interface ReplaceOp {
  kind: "replace";
  id: number; // message seq
  content: string;
  /**
   * Which presentation policy produced `content`.
   *
   * Absent means a human/agent authored the text through the `ctx` tool (a
   * deliberate edit). A number means the harness derived it automatically from
   * the stored original (see context/truncate.ts), so a replay can tell the two
   * apart and re-derive when the policy changes. Without this, a truncated view
   * is indistinguishable from a tool that genuinely returned that text.
   */
  version?: number;
}
/** Host-only op appended by /undo — restores nodes hidden by a delete. */
export interface RestoreOp {
  kind: "restore";
  ids: number[];
}
export type ViewOp = DeleteOp | ReplaceOp | RestoreOp;

/**
 * Session list. Lives in its own database so `fox ls` / `-c` don't have to open
 * (or even know about) every session file. It is a pure cache of what the
 * session databases already contain, so losing it costs a listing, not data.
 */
const INDEX_SCHEMA = `
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    cwd TEXT NOT NULL,
    model TEXT NOT NULL,
    provider TEXT,
    title TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    prompt_tokens INTEGER,
    completion_tokens INTEGER,
    cached_tokens INTEGER,
    preview TEXT,
    mode TEXT NOT NULL DEFAULT 'work'
  );
  CREATE INDEX IF NOT EXISTS idx_sessions_cwd_recent ON sessions(cwd, updated_at DESC);
`;

/** Every listing/lookup projects the same columns, in SessionRow order. */
const SESSION_COLS =
  "id, cwd, model, provider, title, created_at, updated_at, prompt_tokens, completion_tokens, cached_tokens, preview, mode";

/**
 * One database per session. `session_id` columns are kept even though the file
 * scopes them already: every query filters on them, and a session's rows are
 * copied verbatim on fork. The old `REFERENCES sessions(id)` clauses are gone —
 * that table now lives in the index, so the constraint could not resolve.
 */
const SESSION_SCHEMA = `
  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    seq INTEGER NOT NULL,
    session_id TEXT NOT NULL,
    parent_id TEXT,
    role TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    tool_calls TEXT,
    tool_call_id TEXT,
    media TEXT,
    tokens INTEGER NOT NULL DEFAULT 0,
    error TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_seq ON messages(session_id, seq);
  CREATE INDEX IF NOT EXISTS idx_messages_parent ON messages(session_id, parent_id);
  CREATE TABLE IF NOT EXISTS refs (
    session_id TEXT NOT NULL,
    name TEXT NOT NULL,
    message_id TEXT,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (session_id, name)
  );
  CREATE TABLE IF NOT EXISTS ops (
    seq INTEGER NOT NULL,
    session_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    payload TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_ops_seq ON ops(session_id, seq);
  CREATE TABLE IF NOT EXISTS usage (
    session_id TEXT NOT NULL,
    message_id TEXT,
    prompt_tokens INTEGER NOT NULL,
    completion_tokens INTEGER NOT NULL,
    cached_tokens INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_usage_session ON usage(session_id);
  -- lastPromptTokens wants the newest row for a session; an index on
  -- (session_id, created_at) ends with the implicit rowid, so a backwards scan
  -- yields created_at DESC, rowid DESC without sorting every usage row on
  -- every call. rowid alone would be faster still, but imported/forked rows can
  -- carry non-monotonic created_at, so the ordering must stay timestamp-first.
  CREATE INDEX IF NOT EXISTS idx_usage_recent ON usage(session_id, created_at);
  CREATE TABLE IF NOT EXISTS kv (
    session_id TEXT NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (session_id, key)
  );
  -- prune physically deletes usage rows for hidden messages and cannot reach
  -- the index db (it is another file), so the index row's running totals would
  -- keep counting rows that are gone. The marker is how sessionUsage learns to
  -- re-sum instead of trusting them: a running total cannot be decremented from
  -- outside the process that holds the index, but a delete can leave a note.
  CREATE TRIGGER IF NOT EXISTS trg_usage_pruned AFTER DELETE ON usage
  BEGIN
    INSERT OR IGNORE INTO kv (session_id, key, value, updated_at)
    VALUES (OLD.session_id, 'usagePruned', '1', 0);
  END;
  CREATE TABLE IF NOT EXISTS media_blobs (
    hash TEXT PRIMARY KEY,
    mime TEXT NOT NULL,
    bytes INTEGER NOT NULL,
    data BLOB NOT NULL
  );
  -- Derived, disposable: the wire-sized copy of a blob (see store/media.ts).
  -- Persisted because the encode is expensive (~300ms/img, 32s for a
  -- screenshot-heavy session) and a module-level cache would pay it again on
  -- every restart — every fox process would stall before its first request.
  CREATE TABLE IF NOT EXISTS media_wire (
    key TEXT PRIMARY KEY,
    mime TEXT NOT NULL,
    bytes INTEGER NOT NULL,
    data BLOB NOT NULL,
    created_at INTEGER NOT NULL
  );
`;

const USER_VERSION = 5;

let _index: Database | null = null;
/** Insertion-ordered, so the first key is the least recently opened. */
const _sessions = new Map<string, Database>();
/** The subagent tool mints a session per task; without a cap those fds pile up. */
const MAX_OPEN_SESSIONS = 8;
/**
 * Sessions whose handle must survive eviction.
 *
 * The cap alone was fine while nothing enumerated sessions: the harness touched
 * one session and the LRU order kept it hot. The interactive picker breaks that
 * — it reads usage for every session in the list, so the *live* session becomes
 * the least-recently-used and its handle gets closed.
 *
 * Most call sites survive that: they go through `sessionDb`, which reopens on a
 * miss. The ones that do not are the callers that *hold* the `Database` across
 * other work — `forkSession` keeps `srcDb` while it snapshots, and
 * `pruneSession` holds `d` across `projectView` and a VACUUM. A closed
 * `bun:sqlite` handle throws `RangeError: Cannot use a closed database` on next
 * use rather than reopening, so an eviction landing inside one of those is an
 * exception out of the middle of the operation, not a slow path. Measured:
 * a statement prepared before the close still runs, but any new `prepare` on
 * the stale handle throws — so the failure is both real and easy to miss.
 *
 * Pinning is a set rather than a refcount: the harness pins the one session it
 * is driving and unpins on switch, which is the entire lifecycle.
 */
const _pinned = new Set<string>();
/** FOX_AGENT_HOME the open handles belong to; if it moves, they are the wrong files. */
let _home: string | null = null;

/**
 * Prepared-statement cache. Every store call used to do `d.prepare(sql).run(...)`
 * inline, which on a long-lived handle (the index db is opened once per process)
 * leaks a Statement per call — bun:sqlite does not finalize a prepared statement
 * until the handle closes. Keyed by `${dbIdentity}:${sql}` so the same SQL on the
 * same handle reuses one statement. Identity is the session id (or "__index__")
 * rather than the Database object, so a handle that is closed and reopened still
 * finds its cached statements valid; entries for evicted sessions are dropped in
 * `closeAll`/evict to bound memory.
 */
const _stmtCache = new Map<
  Database,
  Map<string, ReturnType<Database["prepare"]>>
>();

/**
 * Every statement a handle has prepared, keyed by the handle itself.
 *
 * `_stmtCache` cannot be the record: it only sees SQL that went through `prep`,
 * while prune.ts and forkSession call `d.prepare(...)` directly and bun:sqlite
 * does not finalize a prepared statement until it is finalized or collected —
 * keeping the db/-wal/-shm files open, so on win32 the unlink that follows a
 * close fails EBUSY. Wrapping the handle (see `trackStatements`) makes the set
 * complete without a single call site having to remember anything.
 */
const _tracked = new WeakMap<
  Database,
  Set<ReturnType<Database["prepare"]>>
>();


/**
 * Cached prepare: reuse one Statement per (db, sql) instead of leaking one per
 * call. Exported for the store modules that hold a `Database` directly
 * (media blobs, import/export, the gateway's blob lookup) — an inline
 * `d.prepare(...)` there is the exact leak this cache exists to prevent, since
 * bun:sqlite does not finalize a statement until the handle closes.
 *
 * Keyed by the Database handle itself, NOT by a session-id string. The string
 * key meant "identity" was resolved by looking the handle up in `_sessions` —
 * and `ensureColumn` runs inside `open()` BEFORE the handle is registered, so
 * its statements were cached under "__anon__". No teardown path could ever
 * finalize them, and on win32 a live statement keeps the db/-wal/-shm files
 * open: `deleteSession` threw EBUSY and the ACP session/delete answered
 * -32603 "resource busy or locked". A handle can also be closed and reopened
 * while its old statements are still cached, which the string key silently
 * treated as a cache hit.
 */
export function prep(
  d: Database,
  sql: string,
): ReturnType<Database["prepare"]> {
  let byDb = _stmtCache.get(d);
  if (!byDb) {
    byDb = new Map();
    _stmtCache.set(d, byDb);
  }
  const hit = byDb.get(sql);
  if (hit) return hit;
  const stmt = d.prepare(sql);
  byDb.set(sql, stmt);
  return stmt;
}

/**
 * Finalize and forget every statement belonging to one handle.
 *
 * Statements BEFORE close(): bun:sqlite keeps the file open while any prepared
 * statement is alive, even after the Database is closed — measured on
 * bun.exe 1.5.0, rm of t.db, t.db-wal and t.db-shm all fail EBUSY with a live
 * statement and all succeed after finalize().
 *
 * Two sources, because they are not the same set: `_stmtCache` holds the ones
 * `prep` reused by SQL text, `_tracked` holds every statement the handle ever
 * made — including the inline `d.prepare(...)` calls in prune.ts and
 * forkSession, which never went through `prep` and so used to keep the file
 * locked after close. `query` statements are finalized by `close()` itself
 * (the bun:sqlite docs say so), but clearing the cache costs nothing and
 * covers a build where that changes.
 */
function dropStmtsFor(d: Database): void {
  const cached = _stmtCache.get(d);
  if (cached) {
    _stmtCache.delete(d);
    for (const stmt of cached.values()) {
      try {
        stmt.finalize();
      } catch {}
    }
  }
  const tracked = _tracked.get(d);
  if (tracked) {
    _tracked.delete(d);
    for (const stmt of tracked) {
      try {
        stmt.finalize();
      } catch {}
    }
  }
  try {
    d.clearQueryCache();
  } catch {}
}

/**
 * Record every statement a handle prepares, whatever call site made it.
 *
 * The EBUSY-on-unlink fix was applied twice at call sites (`prep`, then
 * `ensureColumn`) and each time the next direct `d.prepare(...)` leaked the
 * lock again — prune.ts alone has a dozen. Wrapping the method on the handle
 * at `open()` is the one place that cannot be forgotten.
 */
function trackStatements(d: Database): Database {
  const seen = new Set<ReturnType<Database["prepare"]>>();
  _tracked.set(d, seen);
  const prepare = d.prepare.bind(d);
  d.prepare = ((sql: string, params?: unknown) => {
    const stmt = (prepare as (s: string, p?: unknown) => ReturnType<Database["prepare"]>)(sql, params);
    seen.add(stmt);
    return stmt;
  }) as Database["prepare"];
  return d;
}

function open(path: string, schema: string): Database {
  const d = trackStatements(new Database(path));
  // busy_timeout FIRST, before any pragma that must take a write lock. Two
  // processes opening a fresh FOX_AGENT_HOME at once (a test's store handle and
  // the owner daemon it just spawned; a TUI and `fox --acp` on one session)
  // race here, and `PRAGMA journal_mode = WAL` is the one statement the busy
  // handler does NOT wait for: it needs an exclusive lock to create the WAL, and
  // SQLite returns SQLITE_BUSY immediately instead of calling the handler. That
  // is the "SQLiteError: database is locked" out of a cold start. Measured on
  // Linux: a plain CREATE TABLE in the same connection waits 1.9 s with
  // busy_timeout = 5000, while the WAL pragma failed in 0 ms.
  d.exec("PRAGMA busy_timeout = 5000;");
  // Retried because busy_timeout cannot cover that one statement. The other
  // opener is doing the same switch, so it holds the lock for microseconds; a
  // short spin covers it without ever giving up (a DB stuck in another journal
  // mode would break every write — failing to open at all is worse).
  for (let attempt = 0; ; attempt++) {
    try {
      d.exec("PRAGMA journal_mode = WAL;");
      break;
    } catch (e) {
      const busy = (e as { code?: string }).code === "SQLITE_BUSY";
      if (!busy || attempt >= 100) throw e;
      Bun.sleepSync(50);
    }
  }
  // NORMAL, not FULL: in WAL mode NORMAL is the standard pairing and still
  // corruption-safe — the worst case on an OS crash is losing the last few
  // commits, never a damaged file. FULL made every checkpoint fsync the WAL,
  // and a long session pays that per append: measured 0.15ms per message on a
  // small db but 2.5ms average once the db reached 8k rows (checkpoint bursts).
  d.exec("PRAGMA synchronous = NORMAL;");
  d.exec("PRAGMA foreign_keys = ON;");
  // Memory-map the store instead of copying every page through the pager: the
  // transcript replay reads megabytes per refresh on a long session, and the
  // OS page cache is already holding the file — measured 35ms -> 19ms on a
  // 9.5MB session. Writes are unaffected (mmap only accelerates reads).
  d.exec("PRAGMA mmap_size = 268435456;"); // 256MB
  d.exec(schema);
  d.exec(`PRAGMA user_version = ${USER_VERSION};`);
  return d;
}

/**
 * Prepare the state dir and invalidate cached handles if FOX_AGENT_HOME moved. Tests
 * repoint it between cases, and a handle to the previous directory would keep
 * reading a database nobody asked for.
 */
function ready(): void {
  const home = agentHome();
  if (_home !== null && _home !== home) closeAll();
  _home = home;
  ensureLayout();
}

export function indexDb(): Database {
  ready();
  if (_index) return _index;
  _index = open(indexDbPath(), INDEX_SCHEMA);
  // token totals were added after the first index databases existed
  ensureColumn(_index, "sessions", "prompt_tokens", "prompt_tokens INTEGER");
  ensureColumn(
    _index,
    "sessions",
    "completion_tokens",
    "completion_tokens INTEGER",
  );
  ensureColumn(_index, "sessions", "cached_tokens", "cached_tokens INTEGER");
  ensureColumn(_index, "sessions", "preview", "preview TEXT");
  // a session's model is per-session; the provider column remembers which
  // endpoint it lives on, so resuming one routes back to the right profile
  ensureColumn(_index, "sessions", "provider", "provider TEXT");
  // 'work' (full harness) or 'chat' (read-only tools) — see core/modes.ts
  ensureColumn(_index, "sessions", "mode", "mode TEXT NOT NULL DEFAULT 'work'");
  return _index;
}

/** The database holding one session's log. Opened on demand, LRU-capped. */
export function sessionDb(sessionId: string): Database {
  ready();
  const hit = _sessions.get(sessionId);
  if (hit) {
    // refresh recency: delete+set moves the key to the end of the iteration order
    _sessions.delete(sessionId);
    _sessions.set(sessionId, hit);
    return hit;
  }
  const d = open(sessionDbPath(sessionId), SESSION_SCHEMA);
  ensureColumn(d, "messages", "media", "media TEXT");
  // the cache-read total postdates the sessions that only ever stored prompts
  ensureColumn(d, "usage", "cached_tokens", "cached_tokens INTEGER");
  _sessions.set(sessionId, d);
  evict(sessionId);
  return d;
}

/**
 * Add a column a database created by an older fox-agent lacks. `CREATE TABLE IF
 * NOT EXISTS` only shapes *new* files; an existing session db opened after an
 * upgrade would otherwise throw `no such column` on the first media insert.
 */
function ensureColumn(
  d: Database,
  table: string,
  column: string,
  ddl: string,
): void {
  const cols = prep(d, `PRAGMA table_info(${table})`).all() as {
    name: string;
  }[];
  if (!cols.some((c) => c.name === column))
    d.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}

/**
 * Close handles past the cap, oldest first, skipping pinned sessions.
 *
 * Bounded by the map size rather than looping on `size > cap`: if everything
 * open is pinned there is nothing evictable, and a `while` would spin forever.
 * Going over the cap is the correct outcome there — an fd over budget beats a
 * closed handle under someone's feet.
 *
 * `keep` is the handle the caller is about to return, and it must be immune
 * even though it is not pinned. Without it, a cache over the cap whose older
 * entries are all pinned walks all the way to the newest entry and closes the
 * very handle `sessionDb` just opened — so the caller gets back a closed
 * database and the next `prepare` throws. Found by the all-pinned test:
 * `createSession` failed on its own fresh session.
 */
function evict(keep?: string): void {
  for (const id of [..._sessions.keys()]) {
    if (_sessions.size <= MAX_OPEN_SESSIONS) return;
    if (id === keep || _pinned.has(id)) continue;
    const handle = _sessions.get(id);
    // statements first: a live prepared statement keeps the file open after
    // close(), which is an EBUSY unlink on win32 (see dropStmtsFor)
    if (handle) dropStmtsFor(handle);
    handle?.close();
    _sessions.delete(id);
  }
}

/**
 * Keep this session's handle open until `unpinSession`. Call it for the session
 * a turn loop is actively writing to; see `_pinned`.
 */
export function pinSession(sessionId: string): void {
  _pinned.add(sessionId);
}

export function unpinSession(sessionId: string): void {
  _pinned.delete(sessionId);
  evict();
}

/**
 * Close one session's cached handle (import replaces the file under it; a
 * stale handle would keep answering queries for the file that was just
 * swapped, and on Windows the open handle blocks the write).
 */
export function closeSessionHandle(sessionId: string): void {
  const handle = _sessions.get(sessionId);
  if (handle) dropStmtsFor(handle);
  handle?.close();
  _sessions.delete(sessionId);
}

export function closeAll(): void {
  // Statements BEFORE their handle, everywhere a handle is closed. A live
  // prepared statement keeps the SQLite file open even after `close()` — on
  // win32 that means every later unlink of the db/-wal/-shm fails EBUSY
  // ("database is locked" in the ACP suite's temp cleanup, and the session db
  // that could not be deleted). Measured on bun.exe 1.5.0: after `close()`
  // with a cached statement still alive, rm of t.db, t.db-wal and t.db-shm all
  // fail EBUSY; finalize() first and they all succeed.
  for (const d of _sessions.values()) {
    dropStmtsFor(d);
    d.close();
  }
  if (_index) {
    dropStmtsFor(_index);
    _index.close();
  }
  _sessions.clear();
  _pinned.clear();
  _index = null;
  _home = null;
  // Anything left under a handle that was never registered (a store module
  // holding its own Database) is finalized too, then forgotten.
  for (const d of [..._stmtCache.keys()]) dropStmtsFor(d);
  _stmtCache.clear();
}

export function rid(): string {
  // sortable id: timestamp + unbiased random suffix (randomUUID hex — a modulo
  // over raw bytes would bias the distribution, which code scanning flags).
  // The id is a local db/file identifier, not a credential.
  return `${Date.now().toString(36)}${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
}

/**
 * A strictly increasing clock for `updated_at`, per process.
 *
 * `updated_at` is what /sessions, `fox -c` and the picker rank by, and it has
 * millisecond resolution: two sessions created and touched in the same ms tie,
 * and the `id DESC` tiebreak is then random (ids share a timestamp prefix; only
 * the random suffix differs), so "most recently used" flip-flopped run to run
 * — an intermittent test failure that was really a real ordering bug. A touch
 * is always *after* any previous touch in this process, so force it to be.
 * Drift from wall time is bounded by the number of touches in one ms.
 */
let _lastTouch = 0;
function touch(): number {
  _lastTouch = Math.max(Date.now(), _lastTouch + 1);
  return _lastTouch;
}

export function createSession(
  cwd: string,
  model: string,
  provider?: string | null,
  mode: ChatMode = "work",
): SessionRow {
  // created_at and updated_at are the same stamp at birth (a test and the
  // picker both rely on it), so one touch() serves both — two calls could tick.
  const now = touch();
  const s: SessionRow = {
    id: rid(),
    mode: chatModeOf(mode),
    cwd,
    model,
    provider: provider ?? null,
    title: null,
    created_at: now,
    updated_at: now,
    prompt_tokens: 0,
    completion_tokens: 0,
    cached_tokens: 0,
    preview: null,
  };
  prep(
    indexDb(),
    "INSERT INTO sessions (id, cwd, model, provider, title, created_at, updated_at, prompt_tokens, completion_tokens, cached_tokens, mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  )
    // explicit columns: a migrated index has `preview` as its LAST column, so a
    // positional VALUES would write completion_tokens into it
    .run(
      s.id,
      s.cwd,
      s.model,
      s.provider,
      s.title,
      s.created_at,
      s.updated_at,
      0,
      0,
      0,
      s.mode,
    );
  prep(
    sessionDb(s.id),
    "INSERT OR IGNORE INTO refs VALUES (?, 'main', NULL, ?)",
  ).run(s.id, Date.now());
  return s;
}

export function getSession(id: string): SessionRow | null {
  return prep(
    indexDb(),
    `SELECT ${SESSION_COLS} FROM sessions WHERE id = ?`,
  ).get(id) as SessionRow | null;
}

/**
 * Erase a session: its database file and its row in the index.
 *
 * Both halves matter. Deleting only the file leaves the session listed and
 * openable — `sessionDb` would recreate an empty database under the same id, so
 * `/sessions` shows a ghost. Deleting only the row orphans the file. The cached
 * handle is closed first, because on Windows an open handle blocks the unlink and
 * on any platform a stale handle would keep answering queries for a file that is
 * no longer there.
 *
 * Returns false if the id was not in the index, so callers can report "no such
 * session" instead of silently succeeding.
 */
export function deleteSession(id: string): boolean {
  ready();
  const existed = !!getSession(id);
  // statements BEFORE close(): a live cached statement keeps the db file open
  // past close(), so win32 answers the unlink below with EBUSY — the
  // "resource busy or locked, rm ...sessions/<id>.db" that made an ACP
  // session/delete fail with an internal error.
  const handle = _sessions.get(id);
  if (handle) dropStmtsFor(handle);
  handle?.close();
  _sessions.delete(id);
  // a pin on a session whose file is gone would only keep a future handle to a
  // recreated empty database alive
  _pinned.delete(id);
  const path = sessionDbPath(id);
  for (const p of [path, `${path}-wal`, `${path}-shm`])
    rmSync(p, { force: true });
  prep(indexDb(), "DELETE FROM sessions WHERE id = ?").run(id);
  return existed;
}

/**
 * Drop index rows whose session file is gone. The index is a cache of what
 * lives in sessions/ — a user `rm`-ing the .db files directly used to leave
 * ghosts that listed (with previews!) forever. Reaping here keeps every list
 * and `fox -c` honest without a separate GC pass.
 */
function reapMissing<T extends { id: string }>(rows: T[]): T[] {
  const gone = rows.filter((r) => !existsSync(sessionDbPath(r.id)));
  if (!gone.length) return rows;
  const del = prep(indexDb(), "DELETE FROM sessions WHERE id = ?");
  for (const r of gone) del.run(r.id);
  return rows.filter((r) => !gone.includes(r));
}

/**
 * The session a `fox -c` in this directory should land in: most recently
 * *worked in*, not most recently created. `updated_at` comes from `touch()`,
 * which is strictly increasing per process, so ties only survive across
 * processes touching in the same ms; `id DESC` settles those.
 */
export function latestSessionFor(cwd: string): SessionRow | null {
  // The old version made exactly two attempts and then returned null. Two
  // session files deleted by hand (or two prunes that removed files but left
  // index rows) were enough to make `fox -c` say "no previous session" while
  // live ones sat further down the list.
  //
  // reapMissing DELETES a ghost row, so each iteration advances to the next
  // candidate. `lastId` is the safety net: if a row were somehow not removed,
  // the same id would come back and the loop stops instead of spinning.
  let lastId: string | null = null;
  for (;;) {
    const row = prep(
      indexDb(),
      // Work sessions only: a chat session in the same directory must never be
      // what `fox -c` / `fox share` / `fox export` resumes.
      `SELECT ${SESSION_COLS} FROM sessions WHERE cwd = ? AND mode = 'work' ORDER BY updated_at DESC, id DESC LIMIT 1`,
    ).get(cwd) as SessionRow | null;
    if (!row) return null; // nothing left for this directory
    if (reapMissing([row]).length) return row; // live row
    if (row.id === lastId) return null; // reap did not remove it; stop rather than spin
    lastId = row.id;
  }
}

/**
 * Sessions, most recently worked in first. `cwd` narrows to one directory —
 * the interactive picker offers that as a filter, and passing it here lets
 * SQLite answer from `idx_sessions_cwd_recent` instead of sorting every row.
 *
 * A limit of 0 (or less) means NO limit: `fox ls`, the picker and `fox -c`
 * list every session that is still on disk. That is the default
 * (`sessionListLimit = 0`), because a list you cannot see the end of is what
 * made a session look "gone" — it had merely fallen past row 50.
 */
export function listSessions(
  limit = 0,
  cwd?: string,
  offset = 0,
  mode?: ChatMode,
): SessionRow[] {
  const unlimited = limit <= 0;
  const skip = Math.max(0, Math.floor(offset));
  const where: string[] = [];
  const whereArgs: (string | number)[] = [];
  if (cwd) {
    where.push("cwd = ?");
    whereArgs.push(cwd);
  }
  if (mode) {
    where.push("mode = ?");
    whereArgs.push(mode);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")} ` : "";
  // over-fetch past the ghosts so reaping can't shrink a full page to nothing.
  // There is nothing to over-fetch for an unlimited list: one query, then reap.
  // A non-zero offset over-fetches the skipped rows too (LIMIT offset+limit),
  // because the ghosts can sit ahead of the page as well as inside it.
  for (let fetch = unlimited ? 0 : skip + limit; ; fetch *= 2) {
    const rows = prep(
      indexDb(),
      `SELECT ${SESSION_COLS} FROM sessions ${clause}ORDER BY updated_at DESC, id DESC LIMIT ?`,
    )
      // LIMIT -1 is SQLite's "no limit"; a literal 0 would return nothing
      .all(
        ...whereArgs,
        ...(unlimited ? [-1] : [fetch]),
      ) as SessionRow[];
    const live = reapMissing(rows);
    if (unlimited) return live.slice(skip);
    if (live.length === rows.length || rows.length < fetch || fetch > 10_000)
      return live.slice(skip, skip + limit);
  }
}

/** Session count per cwd, most recently active first — the sidebar's folder rows. */
export function listSessionFolders(mode?: ChatMode): {
  cwd: string;
  count: number;
  updatedAt: number;
  ids: string[];
}[] {
  const rows = prep(
    indexDb(),
    mode
      ? "SELECT id, cwd, updated_at FROM sessions WHERE mode = ?"
      : "SELECT id, cwd, updated_at FROM sessions",
  ).all(...(mode ? [mode] : [])) as {
    id: string;
    cwd: string;
    updated_at: number;
  }[];
  const byCwd = new Map<
    string,
    { cwd: string; count: number; updatedAt: number; ids: string[] }
  >();
  for (const r of reapMissing(rows)) {
    const f = byCwd.get(r.cwd);
    if (f) {
      f.count++;
      f.ids.push(r.id);
      if (r.updated_at > f.updatedAt) f.updatedAt = r.updated_at;
    } else {
      byCwd.set(r.cwd, {
        cwd: r.cwd,
        count: 1,
        updatedAt: r.updated_at,
        ids: [r.id],
      });
    }
  }
  return [...byCwd.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}

export function setRefTitle(sessionId: string, title: string) {
  prep(
    indexDb(),
    "UPDATE sessions SET title = ?, updated_at = ? WHERE id = ?",
  ).run(title.slice(0, 80), touch(), sessionId);
}

/**
 * Copy a session into a brand-new one, up to `uptoSeq` inclusive. The bodies are
 * cloned by `VACUUM INTO` — a consistent snapshot even with a live WAL, which a
 * plain file copy is not — and then rewritten in place inside the copy.
 *
 * Message ids still become `<forkId>:<seq>`. A separate file removes the id
 * collision that forced this originally, but keeping it means an id names the
 * session it belongs to, so a row pasted into a bug report is traceable and a
 * `parent_id` can never silently resolve against the wrong session.
 */
export function forkSession(
  sourceId: string,
  uptoSeq?: number,
): SessionRow | null {
  const src = getSession(sourceId);
  if (!src) return null;

  const now = touch(); // one stamp for created_at and updated_at, as in createSession
  const fork: SessionRow = {
    id: rid(),
    mode: src.mode,
    cwd: src.cwd,
    model: src.model,
    provider: src.provider,
    title: null,
    created_at: now,
    updated_at: now,
    prompt_tokens: 0,
    completion_tokens: 0,
    cached_tokens: 0,
    preview: null,
  };
  const target = sessionDbPath(fork.id);
  ensureLayout();
  // checkpoint first: VACUUM INTO reads the database, and anything still sitting
  // in this process's WAL would otherwise be missing from the snapshot
  const srcDb = sessionDb(sourceId);
  srcDb.exec("PRAGMA wal_checkpoint(FULL);");
  prep(srcDb, "VACUUM INTO ?").run(target);

  const cap = uptoSeq ?? Number.MAX_SAFE_INTEGER;
  const d = sessionDb(fork.id);
  d.transaction(() => {
    prep(d, "DELETE FROM messages WHERE seq > ?").run(cap);
    // a parent cut off by the truncation is dropped rather than left dangling
    d.exec(
      "UPDATE messages SET parent_id = NULL WHERE parent_id IS NOT NULL AND parent_id NOT IN (SELECT id FROM messages)",
    );
    // re-mint ids: parent_id is remapped through the *old* ids, so it has to be
    // rewritten before the ids it points at change
    prep(
      d,
      "UPDATE messages SET parent_id = (SELECT ? || ':' || p.seq FROM messages p WHERE p.id = messages.parent_id) WHERE parent_id IS NOT NULL",
    ).run(fork.id);
    prep(d, "UPDATE messages SET id = ? || ':' || seq, session_id = ?").run(
      fork.id,
      fork.id,
    );
    // A partial fork must not inherit ops that point past the cut: the prep
    // renumbers rows 1..cap, and later appends reuse the same seqs, so an old
    // `delete [4,5,6]` would hide the fork's own new messages 4..6. Drop ops
    // referring past the cut (and a full fork keeps its whole log).
    if (uptoSeq !== undefined) {
      const kept: ViewOp[] = [];
      for (const row of d
        .query("SELECT seq, payload FROM ops WHERE session_id = ? ORDER BY seq")
        .all(sourceId) as { seq: number; payload: string }[]) {
        let op: ViewOp;
        try {
          op = JSON.parse(row.payload) as ViewOp;
        } catch {
          continue;
        }
        const ids =
          op.kind === "replace"
            ? [op.id]
            : op.kind === "delete"
              ? op.ids
              : op.ids;
        if (ids.some((id) => id > cap)) continue;
        kept.push(op);
      }
      d.exec("DELETE FROM ops");
      const ins = d.prepare(
        "INSERT INTO ops (seq, session_id, kind, payload, created_at) VALUES (?, ?, ?, ?, ?)",
      );
      kept.forEach((op, i) =>
        ins.run(i + 1, fork.id, op.kind, JSON.stringify(op), Date.now()),
      );
      // the undo/redo stacks hold seq-keyed inverses of the source's history;
      // they would replay against renumbered rows in the fork
      d.exec("DELETE FROM kv WHERE key IN ('undoStack', 'redoStack')");
    } else {
      prep(d, "UPDATE ops SET session_id = ?").run(fork.id);
    }
    // usage is billing history for the source's calls, not the fork's
    d.exec("DELETE FROM usage");
    prep(d, "UPDATE kv SET session_id = ?").run(fork.id);
    // The delete above trips the prune marker (its row still carried the
    // SOURCE's id), and the rename just handed that marker to the fork. The
    // fork's usage table is empty and its index row is zeroed, so they agree:
    // the marker is not true of the fork and would only force one pointless
    // re-sum on its first usage call.
    kvDelete(fork.id, USAGE_PRUNED_KEY);
    prep(d, "DELETE FROM refs").run();
    const tip = d
      .query("SELECT id FROM messages ORDER BY seq DESC LIMIT 1")
      .get() as { id: string } | undefined;
    prep(d, "INSERT INTO refs VALUES (?, 'main', ?, ?)").run(
      fork.id,
      tip?.id ?? null,
      Date.now(),
    );
  })();

  prep(
    indexDb(),
    "INSERT INTO sessions (id, cwd, model, provider, title, created_at, updated_at, prompt_tokens, completion_tokens, cached_tokens, mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    fork.id,
    fork.cwd,
    fork.model,
    fork.provider,
    null,
    fork.created_at,
    fork.updated_at,
    0,
    0,
    0,
    fork.mode,
  );
  setRefTitle(fork.id, `fork of ${src.title ?? src.id}`);
  return { ...fork, title: `fork of ${src.title ?? src.id}`.slice(0, 80) };
}

export function setSessionModel(
  sessionId: string,
  model: string,
  provider?: string | null,
): void {
  // The provider rides along: a session's model is per-session, and the model
  // id alone cannot say which endpoint serves it.
  if (provider === undefined)
    indexDb().run("UPDATE sessions SET model = ?, updated_at = ? WHERE id = ?", [
      model,
      touch(),
      sessionId,
    ]);
  else
    indexDb().run(
      "UPDATE sessions SET model = ?, provider = ?, updated_at = ? WHERE id = ?",
      [model, provider, touch(), sessionId],
    );
}

/** Switch a session between the full harness and chat's read-only tool set. */
export function setSessionMode(sessionId: string, mode: ChatMode): ChatMode {
  const next = chatModeOf(mode);
  indexDb().run("UPDATE sessions SET mode = ?, updated_at = ? WHERE id = ?", [
    next,
    touch(),
    sessionId,
  ]);
  return next;
}

/**
 * The model + provider most recently used in ANY session.
 *
 * New sessions start here instead of the config default, so switching model in
 * one session carries over to the next one you open. Returns null when no
 * session has ever recorded a model.
 */
export function lastUsedModel(): { model: string; provider: string | null } | null {
  const row = prep(
    indexDb(),
    "SELECT model, provider FROM sessions ORDER BY updated_at DESC, id DESC LIMIT 1",
  ).get() as { model: string; provider: string | null } | undefined;
  if (!row?.model) return null;
  return { model: row.model, provider: row.provider ?? null };
}

export function appendMessage(
  sessionId: string,
  msg: Partial<
    Pick<
      MessageRow,
      "id" | "parent_id" | "tool_calls" | "tool_call_id" | "media" | "error"
    >
  > & {
    role: Role;
    content: string;
    tokens: number;
  },
): MessageRow {
  const d = sessionDb(sessionId);
  // MAX(seq)+1 then INSERT must be atomic: two writers reading the same MAX
  // would collide on idx_messages_seq or silently reorder the transcript.
  d.exec("BEGIN IMMEDIATE");
  let m: MessageRow;
  try {
    const row = d
      .query(
        "SELECT COALESCE(MAX(seq),0)+1 AS n FROM messages WHERE session_id = ?",
      )
      .get(sessionId) as { n: number };
    m = {
      id: msg.id ?? rid(),
      seq: row.n,
      session_id: sessionId,
      parent_id: msg.parent_id ?? null,
      role: msg.role,
      content: msg.content ?? "",
      tool_calls: msg.tool_calls ?? null,
      tool_call_id: msg.tool_call_id ?? null,
      media: msg.media ?? null,
      tokens: msg.tokens,
      error: msg.error ?? null,
      created_at: Date.now(),
    };
    prep(
      d,
      // explicit column list: a db migrated by ALTER has `media` as its LAST
      // column, so positional VALUES would write media into tokens
      "INSERT INTO messages (id, seq, session_id, parent_id, role, content, tool_calls, tool_call_id, media, tokens, error, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(
      m.id,
      m.seq,
      m.session_id,
      m.parent_id,
      m.role,
      m.content,
      m.tool_calls,
      m.tool_call_id,
      m.media,
      m.tokens,
      m.error,
      m.created_at,
    );
    d.exec("COMMIT");
  } catch (e) {
    try {
      d.exec("ROLLBACK");
    } catch {}
    throw e;
  }

  if (m.role === "user") {
    const s = getSession(sessionId);
    if (!s?.title)
      setRefTitle(sessionId, m.content.replace(/\s+/g, " ").slice(0, 60));
  }
  // keep the index's recency in step with the log, so /sessions sorts sensibly.
  // touch(), not m.created_at: a same-ms create+append must still order the
  // appended session after the untouched one, and ms resolution alone ties.
  // The preview rides the same write: pickers show it without opening session files.
  const snippet =
    (m.role === "user" || m.role === "assistant") && m.content.trim()
      ? m.content.replace(/\s+/g, " ").trim().slice(0, 120)
      : null;
  if (snippet)
    indexDb().run(
      "UPDATE sessions SET updated_at = ?, preview = ? WHERE id = ?",
      [touch(), snippet, sessionId],
    );
  else
    indexDb().run("UPDATE sessions SET updated_at = ? WHERE id = ?", [
      touch(),
      sessionId,
    ]);
  advanceMain(sessionId, m.id);
  return m;
}

/**
 * One message by seq, WITHOUT its media column.
 *
 * `media` holds base64 attachments — tens of MB across a real session — and
 * every caller of this function reads only text: the transcript's row reader,
 * the undo paths, the ctx existence checks. `SELECT *` dragged those blobs
 * through SQLite on all of them; the resume path does ~3 reads per slot, so a
 * media-heavy session paid the whole payload repeatedly (measured: 2165 ms vs
 * 5 ms for the same session with the column excluded).
 *
 * The provider boundary needs media, and it reads through `allMessages` /
 * `renderContext`, not this. A caller that genuinely needs the bytes must go
 * through the media store (store/media.ts) anyway, which is the only place that
 * hydrates refs.
 */
export function getMessage(sessionId: string, seq: number): MessageRow | null {
  return prep(
    sessionDb(sessionId),
    "SELECT id, seq, session_id, parent_id, role, content, tool_calls, tool_call_id, NULL AS media, tokens, error, created_at FROM messages WHERE session_id = ? AND seq = ?",
  ).get(sessionId, seq) as MessageRow | null;
}

/**
 * One message by seq, INCLUDING its media column.
 *
 * Only for the view's restore path: a node whose body was dropped from the
 * resident projection while an op hid it (see applyOp) must be put back
 * verbatim when it is un-hidden. `getMessage` is the cheap reader everything
 * else uses; this one costs the attachment payload, so it is called once per
 * restored node, never per render.
 */
export function getMessageWithMedia(
  sessionId: string,
  seq: number,
): MessageRow | null {
  return prep(
    sessionDb(sessionId),
    "SELECT id, seq, session_id, parent_id, role, content, tool_calls, tool_call_id, media, tokens, error, created_at FROM messages WHERE session_id = ? AND seq = ?",
  ).get(sessionId, seq) as MessageRow | null;
}

export function lastMessage(sessionId: string): MessageRow | null {
  return prep(
    sessionDb(sessionId),
    "SELECT id, seq, session_id, parent_id, role, content, tool_calls, tool_call_id, NULL AS media, tokens, error, created_at FROM messages WHERE session_id = ? ORDER BY seq DESC LIMIT 1",
  ).get(sessionId) as MessageRow | null;
}

export function allMessages(sessionId: string): MessageRow[] {
  return prep(
    sessionDb(sessionId),
    "SELECT * FROM messages WHERE session_id = ? ORDER BY seq",
  ).all(sessionId) as MessageRow[];
}

/**
 * Transcript-replay load: skips the columns the TUI never displays (media,
 * tokens, error, the id/parent graph). `SELECT *` dragged every stored base64
 * media blob through SQLite on every replay just to drop it in the projection
 * — on media-heavy sessions that is megabytes of deserialize per refresh.
 * The turn loop keeps allMessages; only the transcript projection is lite.
 */
export function allMessagesLite(sessionId: string): MessageRow[] {
  return prep(
    sessionDb(sessionId),
    "SELECT seq, role, content, tool_calls, tool_call_id FROM messages WHERE session_id = ? ORDER BY seq",
  ).all(sessionId) as MessageRow[];
}

/** Messages with seq > afterSeq — the incremental feed for the view cache. */
export function messagesAfter(
  sessionId: string,
  afterSeq: number,
): MessageRow[] {
  return prep(
    sessionDb(sessionId),
    "SELECT * FROM messages WHERE session_id = ? AND seq > ? ORDER BY seq",
  ).all(sessionId, afterSeq) as MessageRow[];
}

const MESSAGE_INDEX_COLS =
  "seq, role, tool_calls, tool_call_id, CASE WHEN error IS NULL THEN 0 ELSE 1 END AS has_error, LENGTH(content) AS content_len";

/** Metadata-only message rows for the display projection (never the body). */
export function messageIndexRows(sessionId: string): MessageIndexRow[] {
  return prep(
    sessionDb(sessionId),
    `SELECT ${MESSAGE_INDEX_COLS} FROM messages WHERE session_id = ? ORDER BY seq`,
  ).all(sessionId) as MessageIndexRow[];
}

/** Metadata-only rows with seq > afterSeq — the incremental display feed. */
export function messageIndexRowsAfter(
  sessionId: string,
  afterSeq: number,
): MessageIndexRow[] {
  return prep(
    sessionDb(sessionId),
    `SELECT ${MESSAGE_INDEX_COLS} FROM messages WHERE session_id = ? AND seq > ? ORDER BY seq`,
  ).all(sessionId, afterSeq) as MessageIndexRow[];
}

/** Ops with seq > afterSeq — same, for the op log. */
export function opsAfter(sessionId: string, afterSeq: number): OpRow[] {
  return prep(
    sessionDb(sessionId),
    "SELECT * FROM ops WHERE session_id = ? AND seq > ? ORDER BY seq",
  ).all(sessionId, afterSeq) as OpRow[];
}

function advanceMain(sessionId: string, messageId: string) {
  prep(
    sessionDb(sessionId),
    "UPDATE refs SET message_id = ?, updated_at = ? WHERE session_id = ? AND name = 'main'",
  ).run(messageId, Date.now(), sessionId);
}

export function getRef(sessionId: string, name = "main"): string | null {
  const r = prep(
    sessionDb(sessionId),
    "SELECT message_id FROM refs WHERE session_id = ? AND name = ?",
  ).get(sessionId, name) as { message_id: string } | undefined;
  return r?.message_id ?? null;
}

export function appendOps(sessionId: string, ops: ViewOp[]): void {
  if (!ops.length) return;
  const d = sessionDb(sessionId);
  d.exec("BEGIN IMMEDIATE");
  try {
    // Monotonic high-water mark, not MAX(seq)+1: prune bakes and deletes op
    // rows, so MAX would reuse a seq a warm projection has already passed.
    let seq = nextOpSeq(sessionId);
    const ins = prep(
      d,
      "INSERT INTO ops (seq, session_id, kind, payload, created_at) VALUES (?, ?, ?, ?, ?)",
    );
    for (const op of ops)
      ins.run(seq++, sessionId, op.kind, JSON.stringify(op), Date.now());
    d.exec("COMMIT");
  } catch (e) {
    try {
      d.exec("ROLLBACK");
    } catch {}
    throw e;
  }
}

export function allOps(sessionId: string): OpRow[] {
  return prep(
    sessionDb(sessionId),
    "SELECT * FROM ops WHERE session_id = ? ORDER BY seq",
  ).all(sessionId) as OpRow[];
}

/**
 * How many ops a session's log holds. `allOps(id).length` deserialises every
 * row (1.4ms at 800 ops, linear with history), and the gateway's status bar
 * polls this on every store change — the count is a covering-index scan of
 * `idx_ops_seq` instead.
 */
export function opsCount(sessionId: string): number {
  const r = prep(
    sessionDb(sessionId),
    "SELECT COUNT(*) AS n FROM ops WHERE session_id = ?",
  ).get(sessionId) as { n: number };
  return r.n;
}

/**
 * Next op seq for a session. After `pruneSession` bakes and deletes ops,
 * `MAX(seq)+1` reuses numbers that a warm projection has already passed as its
 * `lastOpSeq`, so the new ops are invisible to `opsAfter` — callers must use a
 * monotonic high-water mark (kept in `kv`) instead of the table maximum.
 */
export function nextOpSeq(sessionId: string): number {
  const row = prep(
    sessionDb(sessionId),
    "SELECT COALESCE(MAX(seq),0)+1 AS n FROM ops WHERE session_id = ?",
  ).get(sessionId) as { n: number };
  const hw = kvGet<number>(sessionId, "opsHighWater") ?? 0;
  const next = Math.max(row.n, hw + 1);
  if (next > hw) kvSet(sessionId, "opsHighWater", next);
  return next;
}

/**
 * Undo without rewriting history: appends the inverse of the newest op
 * (delete -> restore, replace -> replace with original content). The log
 * stays INSERT-only; projection replays the compensation.
 */
export function undoLastOp(sessionId: string): string | null {
  const d = sessionDb(sessionId);
  const last = d
    .query("SELECT * FROM ops WHERE session_id = ? ORDER BY seq DESC LIMIT 1")
    .get(sessionId) as OpRow | undefined;
  if (!last) return null;
  const op = JSON.parse(last.payload) as ViewOp;
  if (op.kind === "delete") {
    appendOps(sessionId, [{ kind: "restore", ids: [...op.ids] }]);
    return `restored ${op.ids.length} node(s)`;
  }
  if (op.kind === "restore") {
    appendOps(sessionId, [{ kind: "delete", ids: [...op.ids] }]);
    return `re-hid ${op.ids.length} node(s)`;
  }
  // undo of a replace steps back one view state: the newest *earlier* replace
  // of the same node if there is one, else the stored original.
  const prior = d
    .query(
      "SELECT payload FROM ops WHERE session_id = ? AND kind = 'replace' AND seq < ? ORDER BY seq DESC",
    )
    .all(sessionId, last.seq) as { payload: string }[];
  for (const r of prior) {
    const p = JSON.parse(r.payload) as ReplaceOp;
    if (p.id === op.id) {
      appendOps(sessionId, [
        { kind: "replace", id: op.id, content: p.content },
      ]);
      return `reverted m${op.id} to its previous edit`;
    }
  }
  const orig = getMessage(sessionId, op.id);
  if (!orig) return null;
  appendOps(sessionId, [{ kind: "replace", id: op.id, content: orig.content }]);
  return `restored original content of m${op.id}`;
}

// ---- IDE-style undo/redo stack ----

/**
 * One undoable step. `forward` is the batch as applied; `backward` is its
 * pre-computed inverse, captured at apply time so a `replace` can restore the
 * EXACT prior content even after later edits (the log-only `undoLastOp` cannot:
 * it inverts whatever the newest op is, so the second /undo inverts the first
 * undo's own compensation and the pair just toggles — the "two undos do
 * nothing" bug). A batch (one ctx call, one marker revert) is ONE step, so a
 * single /undo reverts the whole action, like an IDE.
 */
interface UndoEntry {
  forward: ViewOp[];
  backward: ViewOp[];
  label: string;
}

/** The content a node currently shows: its newest replace, else the stored row. */
function currentViewContent(sessionId: string, id: number): string {
  const ops = allOps(sessionId);
  for (let i = ops.length - 1; i >= 0; i--) {
    const p = JSON.parse(ops[i].payload) as ViewOp;
    if (p.kind === "replace" && p.id === id) return p.content;
  }
  return getMessage(sessionId, id)?.content ?? "";
}

/** Inverse of a batch in reverse order, capturing prior content for replaces. */
function invertBatch(sessionId: string, ops: ViewOp[]): ViewOp[] {
  const inv: ViewOp[] = [];
  for (let i = ops.length - 1; i >= 0; i--) {
    const op = ops[i];
    if (op.kind === "delete") inv.push({ kind: "restore", ids: [...op.ids] });
    else if (op.kind === "restore")
      inv.push({ kind: "delete", ids: [...op.ids] });
    else if (op.kind === "replace")
      inv.push({
        kind: "replace",
        id: op.id,
        content: currentViewContent(sessionId, op.id),
      });
  }
  return inv;
}

/**
 * Apply a view-op batch AND record it as one undo step. Every context-surgery
 * entry point (the [N] marker menu, the ctx tool) routes through here so /undo
 * and /redo share one coherent stack. A new step clears the redo branch, exactly
 * like an editor: once you act after undoing, the redone future is gone.
 */
export function applyViewOps(
  sessionId: string,
  ops: ViewOp[],
  label: string,
): void {
  if (!ops.length) return;
  const backward = invertBatch(sessionId, ops); // BEFORE append: capture prior content
  appendOps(sessionId, ops);
  const undo = kvGet<UndoEntry[]>(sessionId, "undoStack") ?? [];
  undo.push({ forward: ops, backward, label });
  kvSet(sessionId, "undoStack", undo);
  kvSet(sessionId, "redoStack", []);
}

/** Undo the newest step: append its inverse, move it to the redo stack. */
export function undoOp(sessionId: string): string | null {
  const undo = kvGet<UndoEntry[]>(sessionId, "undoStack") ?? [];
  const entry = undo.pop();
  if (!entry) return null;
  appendOps(sessionId, entry.backward);
  kvSet(sessionId, "undoStack", undo);
  const redo = kvGet<UndoEntry[]>(sessionId, "redoStack") ?? [];
  redo.push(entry);
  kvSet(sessionId, "redoStack", redo);
  return entry.label;
}

/** Redo the newest undone step: re-apply it, move it back to the undo stack. */
export function redoOp(sessionId: string): string | null {
  const redo = kvGet<UndoEntry[]>(sessionId, "redoStack") ?? [];
  const entry = redo.pop();
  if (!entry) return null;
  appendOps(sessionId, entry.forward);
  kvSet(sessionId, "redoStack", redo);
  const undo = kvGet<UndoEntry[]>(sessionId, "undoStack") ?? [];
  undo.push(entry);
  kvSet(sessionId, "undoStack", undo);
  return entry.label;
}

// ---- session-scoped key/value (todos, task lineage, ...) ----

export function kvSet(sessionId: string, key: string, value: unknown): void {
  prep(
    sessionDb(sessionId),
    "INSERT INTO kv VALUES (?, ?, ?, ?) ON CONFLICT(session_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
  ).run(sessionId, key, JSON.stringify(value), Date.now());
}

export function kvGet<T>(sessionId: string, key: string): T | null {
  const r = prep(
    sessionDb(sessionId),
    "SELECT value FROM kv WHERE session_id = ? AND key = ?",
  ).get(sessionId, key) as { value: string } | undefined;
  if (!r) return null;
  try {
    return JSON.parse(r.value) as T;
  } catch {
    return null;
  }
}

/** Remove one key. A missing key is a no-op, not an error — `ToolKv.delete`
 *  is called defensively by tools that may run on a fresh session. */
export function kvDelete(sessionId: string, key: string): void {
  prep(
    sessionDb(sessionId),
    "DELETE FROM kv WHERE session_id = ? AND key = ?",
  ).run(sessionId, key);
}

// ---- usage ----

/** Key the usage-prune trigger (see SESSION_SCHEMA) writes. */
const USAGE_PRUNED_KEY = "usagePruned";

/** The aggregate the index row's running totals mirror. */
function sumUsage(sessionId: string): {
  prompt: number;
  completion: number;
  cached: number;
} {
  const r = prep(
    sessionDb(sessionId),
    "SELECT COALESCE(SUM(prompt_tokens),0) AS p, COALESCE(SUM(completion_tokens),0) AS c, COALESCE(SUM(cached_tokens),0) AS k FROM usage WHERE session_id = ?",
  ).get(sessionId) as { p: number; c: number; k: number };
  return { prompt: r.p, completion: r.c, cached: r.k };
}

/** Does the session file hold any usage rows at all? One index seek. */
function hasUsageRows(sessionId: string): boolean {
  return !!prep(
    sessionDb(sessionId),
    "SELECT 1 FROM usage WHERE session_id = ? LIMIT 1",
  ).get(sessionId);
}

/** Write totals onto the index row and clear the marker that invalidated them. */
function storeUsageTotals(
  sessionId: string,
  u: { prompt: number; completion: number; cached: number },
): void {
  prep(
    indexDb(),
    "UPDATE sessions SET prompt_tokens = ?, completion_tokens = ?, cached_tokens = ? WHERE id = ?",
  ).run(u.prompt, u.completion, u.cached, sessionId);
  kvDelete(sessionId, USAGE_PRUNED_KEY);
}

/**
 * Record one provider call's billing against a session.
 *
 * `cachedTokens` is input *read* from the prefix cache — a subset of
 * `promptTokens`, not a third bucket, so the index row's running totals still
 * add up to what was billed. Optional because it is genuinely optional
 * information: a call site (or a test) with nothing to report means "no cache
 * detail", which is 0.
 */
export function recordUsage(
  sessionId: string,
  messageId: string | null,
  promptTokens: number,
  completionTokens: number,
  cachedTokens = 0,
) {
  // An index row written 0,0,0 over usage rows that already exist (an IMPORT
  // cannot know the totals — transfer.ts never opens the db) must not take a
  // bare increment: that reports only the calls made since the import, and
  // `sessionUsage`'s zero-guard can no longer see the history once the row is
  // non-zero. Checked BEFORE the insert; the re-sum after it includes the row
  // just written.
  const before = getSession(sessionId);
  const unseededZero =
    before !== null &&
    before.prompt_tokens === 0 &&
    before.completion_tokens === 0 &&
    before.cached_tokens === 0 &&
    hasUsageRows(sessionId);
  // explicit columns: a migrated session has `cached_tokens` appended AFTER
  // `created_at`, so a positional VALUES would put the timestamp in it
  prep(
    sessionDb(sessionId),
    "INSERT INTO usage (session_id, message_id, prompt_tokens, completion_tokens, cached_tokens, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(
    sessionId,
    messageId,
    promptTokens,
    completionTokens,
    cachedTokens,
    Date.now(),
  );
  if (unseededZero) {
    storeUsageTotals(sessionId, sumUsage(sessionId));
    return;
  }
  // running totals on the index row too, so a session listing never has to open
  // the file to answer "how much has this session burned" — NULL means a legacy
  // row awaiting backfill, and a NULL must STAY NULL: adding to it would drop
  // the history `sessionUsage` is supposed to re-sum, so the fallback would then
  // trust a total that only counts calls made after the upgrade.
  prep(
    indexDb(),
    "UPDATE sessions SET prompt_tokens = CASE WHEN prompt_tokens IS NULL THEN NULL ELSE prompt_tokens + ? END, completion_tokens = CASE WHEN completion_tokens IS NULL THEN NULL ELSE completion_tokens + ? END, cached_tokens = CASE WHEN cached_tokens IS NULL THEN NULL ELSE cached_tokens + ? END WHERE id = ?",
  ).run(promptTokens, completionTokens, cachedTokens, sessionId);
}

/** Backfill the index's token totals from the session file (legacy rows). */
export function backfillUsage(sessionId: string): {
  prompt: number;
  completion: number;
  cached: number;
} {
  const u = sumUsage(sessionId);
  storeUsageTotals(sessionId, u);
  return u;
}

/**
 * Legacy-row repair for `preview`: read the last user/assistant text message
 * from the session's own database once and cache it in the index. An empty
 * result is cached as "" so the listing doesn't reopen the file forever.
 */
export function backfillPreview(sessionId: string): string {
  const m = prep(
    sessionDb(sessionId),
    "SELECT content FROM messages WHERE session_id = ? AND role IN ('user', 'assistant') AND content != '' ORDER BY seq DESC LIMIT 1",
  ).get(sessionId) as { content: string } | null;
  const preview = m ? m.content.replace(/\s+/g, " ").trim().slice(0, 120) : "";
  prep(indexDb(), "UPDATE sessions SET preview = ? WHERE id = ?").run(
    preview,
    sessionId,
  );
  return preview;
}

/**
 * A session's billing: the input that was re-sent from the prefix cache is
 * summed alongside what was billed, so a hit rate is
 * `cached / prompt` without a second query.
 *
 * The totals come off the session's INDEX ROW (one primary-key lookup), which
 * `recordUsage` keeps current — the SUM over the usage table is an O(rows) scan
 * of a table that grows with the session, and this is called on every status
 * poll. Three cases make the row untrustworthy and fall back to the aggregate:
 * NULL totals (a pre-migration row), the `usagePruned` marker `pruneSession`
 * leaves when it physically deletes usage rows, and zero totals over a file
 * that still holds usage rows (an IMPORT writes the index row with 0,0,0 from
 * its manifest — transfer.ts cannot know the totals — while the db it installs
 * carries the source's usage rows). The last two cannot decrement or seed a
 * running total from outside the file that owns it; the fallback writes back
 * what it summed, so the next call takes the fast path again.
 */
export function sessionUsage(sessionId: string): {
  prompt: number;
  completion: number;
  cached: number;
} {
  const row = getSession(sessionId);
  if (
    row &&
    row.prompt_tokens !== null &&
    row.completion_tokens !== null &&
    row.cached_tokens !== null
  ) {
    const zero =
      row.prompt_tokens === 0 &&
      row.completion_tokens === 0 &&
      row.cached_tokens === 0;
    // the zero case must check the file: an imported session's index row is
    // written 0,0,0 over usage rows that really were billed
    if (!kvGet(sessionId, USAGE_PRUNED_KEY) && !(zero && hasUsageRows(sessionId)))
      return {
        prompt: row.prompt_tokens,
        completion: row.completion_tokens,
        cached: row.cached_tokens,
      };
  }
  const u = sumUsage(sessionId);
  // repair: the row is (again) backed by what the usage rows actually say
  if (row) storeUsageTotals(sessionId, u);
  return u;
}

/**
 * Most recent provider-reported prompt size — i.e. how big the context
 * actually was last call. Unlike sessionUsage().prompt (a running total) this
 * tracks the live window and drops after a compaction.
 */
export function lastPromptTokens(sessionId: string): number {
  // The TUI status bar calls this on every streamed delta, so it must stay a
  // single index descent (idx_usage_recent, backwards) and a cached statement.
  const r = prep(
    sessionDb(sessionId),
    "SELECT prompt_tokens AS p FROM usage WHERE session_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1",
  ).get(sessionId) as { p: number } | undefined;
  return r?.p ?? 0;
}
