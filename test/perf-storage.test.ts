/**
 * Correctness pins for the storage performance fixes:
 *  - `lastPromptTokens` is index-backed (`idx_usage_recent`) yet still orders
 *    by `created_at DESC, rowid DESC` — imported rows can carry non-monotonic
 *    timestamps, so rowid order must not be trusted;
 *  - the index is created on session databases that predate it (an upgrade,
 *    not only a fresh file);
 *  - `sessionUsage` reads the session index row's running totals and agrees
 *    with the SUM over the usage table, including the legacy NULL path;
 *  - `opsCount` is a COUNT over the existing index and equals `allOps().length`.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeTmp } from "./fixtures/tmp.ts";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fox-perf-storage-"));
  process.env.FOX_AGENT_HOME = dir;
  process.env.FOX_AGENT_CONFIG = join(dir, "config.toml");
});

afterEach(async () => {
  const db = await import("../src/store/db.ts");
  db.closeAll();
  removeTmp(dir);
  delete process.env.FOX_AGENT_HOME;
  delete process.env.FOX_AGENT_CONFIG;
});

describe("usage query plans", () => {
  test("lastPromptTokens is index-backed with no temp b-tree sort", async () => {
    const db = await import("../src/store/db.ts");
    const s = db.createSession("/w", "m1");
    const d = db.sessionDb(s.id);
    const plan = d
      .query(
        "EXPLAIN QUERY PLAN SELECT prompt_tokens AS p FROM usage WHERE session_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1",
      )
      .all(s.id) as { detail: string }[];
    const text = plan.map((r) => r.detail).join(" | ");
    // perf constraint: this runs on every streamed delta via the status bar and
    // sorted the whole session's usage rows before idx_usage_recent existed
    expect(text).toContain("idx_usage_recent");
    expect(text).not.toContain("TEMP B-TREE");
  });

  test("lastPromptTokens still orders by created_at, not rowid, when timestamps are non-monotonic", async () => {
    const db = await import("../src/store/db.ts");
    const s = db.createSession("/w", "m1");
    const d = db.sessionDb(s.id);
    const ins = d.prepare(
      "INSERT INTO usage (session_id, message_id, prompt_tokens, completion_tokens, cached_tokens, created_at) VALUES (?, NULL, ?, 1, 0, ?)",
    );
    // rowid order is 1000, 500, 900: the newest by created_at is rowid 1, not
    // the last row — imported history out of timestamp order
    ins.run(s.id, 11, 1000); // rowid 1, created_at 1000
    ins.run(s.id, 22, 500); //  rowid 2, created_at 500
    ins.run(s.id, 33, 900); //  rowid 3, created_at 900
    // correctness: the old ORDER BY created_at DESC, rowid DESC picks rowid 1
    expect(db.lastPromptTokens(s.id)).toBe(11);

    // the tie-break is rowid: two rows at the same timestamp take the later row
    ins.run(s.id, 44, 1000); // rowid 4
    expect(db.lastPromptTokens(s.id)).toBe(44);
  });

  test("idx_usage_recent is created on a session db that predates it", async () => {
    const db = await import("../src/store/db.ts");
    const { Database } = await import("bun:sqlite");
    const { sessionDbPath } = await import("../src/core/paths.ts");
    const s = db.createSession("/w", "m1");
    const path = sessionDbPath(s.id);
    // simulate an old session file: no idx_usage_recent and no prune-marker
    // trigger, closed handle
    db.closeAll();
    const raw = new Database(path);
    raw.exec(
      "DROP INDEX IF EXISTS idx_usage_recent; DROP TRIGGER IF EXISTS trg_usage_pruned;",
    );
    const before = raw
      .query(
        "SELECT name FROM sqlite_master WHERE name IN ('idx_usage_recent','trg_usage_pruned')",
      )
      .all();
    expect(before).toHaveLength(0);
    raw.close();

    // reopening through sessionDb must re-run the schema and add both: the
    // index for the query plan, the trigger for the prune marker
    db.sessionDb(s.id);
    const d = db.sessionDb(s.id);
    const after = d
      .query(
        "SELECT type, name FROM sqlite_master WHERE name IN ('idx_usage_recent','trg_usage_pruned')",
      )
      .all() as { type: string; name: string }[];
    expect(after).toHaveLength(2);
    // perf/correctness constraint: without the trigger an upgraded db that
    // prune later empties keeps trusting its index-row running totals
    d.exec("DELETE FROM usage;");
    expect(db.sessionUsage(s.id)).toEqual({ prompt: 0, completion: 0, cached: 0 });
    // perf constraint: the index is only a win if the query actually takes it —
    // an upgraded db that has the index but still sorts is the original bug
    const plan = d
      .query(
        "EXPLAIN QUERY PLAN SELECT prompt_tokens AS p FROM usage WHERE session_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1",
      )
      .all(s.id) as { detail: string }[];
    const text = plan.map((r) => r.detail).join(" | ");
    expect(text).toContain("idx_usage_recent");
    expect(text).not.toContain("TEMP B-TREE");
  });
});

describe("sessionUsage index-row totals", () => {
  test("sessionUsage equals the SUM over the usage table", async () => {
    const db = await import("../src/store/db.ts");
    const s = db.createSession("/w", "m1");
    db.recordUsage(s.id, null, 100, 10, 30);
    db.recordUsage(s.id, null, 250, 20, 60);
    db.recordUsage(s.id, null, 400, 35, 0);
    const d = db.sessionDb(s.id);
    const sum = d
      .query(
        "SELECT COALESCE(SUM(prompt_tokens),0) AS p, COALESCE(SUM(completion_tokens),0) AS c, COALESCE(SUM(cached_tokens),0) AS k FROM usage WHERE session_id = ?",
      )
      .get(s.id) as { p: number; c: number; k: number };
    // perf constraint: the index row is read instead of summing the table on
    // every status poll, so the two must answer identically
    expect(db.sessionUsage(s.id)).toEqual({
      prompt: sum.p,
      completion: sum.c,
      cached: sum.k,
    });
    expect(sum).toEqual({ p: 750, c: 65, k: 90 });
  });

  test("legacy NULL totals fall back to the usage-table SUM", async () => {
    const db = await import("../src/store/db.ts");
    const s = db.createSession("/w", "m1");
    db.recordUsage(s.id, null, 42, 7, 30);
    // a row written before the index carried totals
    db.indexDb()
      .prepare(
        "UPDATE sessions SET prompt_tokens = NULL, completion_tokens = NULL, cached_tokens = NULL WHERE id = ?",
      )
      .run(s.id);
    expect(db.sessionUsage(s.id)).toEqual({
      prompt: 42,
      completion: 7,
      cached: 30,
    });
  });

  test("a zeroed index row over usage rows (an import) falls back to the SUM", async () => {
    const db = await import("../src/store/db.ts");
    const s = db.createSession("/w", "m1");
    db.recordUsage(s.id, null, 500, 50, 300);
    // bug this pins: an IMPORT writes the index row with 0,0,0 (the manifest
    // carries no totals, and transfer.ts cannot sum a db it never opens), while
    // the installed session file keeps the source's usage rows. The fast path
    // trusted that 0,0,0 and reported a billed session as costing nothing.
    db.indexDb()
      .prepare(
        "UPDATE sessions SET prompt_tokens = 0, completion_tokens = 0, cached_tokens = 0 WHERE id = ?",
      )
      .run(s.id);
    expect(db.sessionUsage(s.id)).toEqual({
      prompt: 500,
      completion: 50,
      cached: 300,
    });
    // and the fallback repairs the row, so the next read is fast and right
    expect(db.getSession(s.id)!.prompt_tokens).toBe(500);
    expect(db.sessionUsage(s.id)).toEqual({
      prompt: 500,
      completion: 50,
      cached: 300,
    });
  });

  test("a new call landing on a legacy NULL row still counts the history", async () => {
    const db = await import("../src/store/db.ts");
    const s = db.createSession("/w", "m1");
    db.recordUsage(s.id, null, 100, 10, 0);
    // a pre-migration session: its usage row exists, its index totals are NULL
    db.indexDb()
      .prepare(
        "UPDATE sessions SET prompt_tokens = NULL, completion_tokens = NULL, cached_tokens = NULL WHERE id = ?",
      )
      .run(s.id);
    // bug this pins: a resumed legacy session records a NEW call before anyone
    // reads sessionUsage. Incrementing the NULL into a number (COALESCE(?, 0))
    // would report only the post-upgrade call, while sessionUsage's NULL check
    // could no longer see the history it is meant to re-sum.
    db.recordUsage(s.id, null, 50, 5, 0);
    expect(db.getSession(s.id)!.prompt_tokens).toBeNull();
    // perf constraint: sessionUsage stays the cheap index-row read, which is
    // only sound if the row it trusts accounts for every usage row — so its
    // answer must agree with the aggregate
    expect(db.sessionUsage(s.id)).toEqual({
      prompt: 150,
      completion: 15,
      cached: 0,
    });
  });

  test("a new call landing on a zeroed import row reseeds it from the SUM", async () => {
    const db = await import("../src/store/db.ts");
    const s = db.createSession("/w", "m1");
    db.recordUsage(s.id, null, 500, 50, 0);
    // an IMPORT writes the index row 0,0,0 from its manifest over usage rows
    // transfer.ts never summed
    db.indexDb()
      .prepare(
        "UPDATE sessions SET prompt_tokens = 0, completion_tokens = 0, cached_tokens = 0 WHERE id = ?",
      )
      .run(s.id);
    // bug this pins: the next call lands BEFORE anyone reads sessionUsage, so a
    // bare increment makes the row non-zero and sessionUsage's zero-guard can no
    // longer notice the imported rows — it reported 20/2 instead of 520/52
    db.recordUsage(s.id, null, 20, 2, 0);
    expect(db.sessionUsage(s.id)).toEqual({
      prompt: 520,
      completion: 52,
      cached: 0,
    });
    expect(db.getSession(s.id)!.prompt_tokens).toBe(520);
  });

  test("a genuinely unused session stays on the fast path, not the SUM", async () => {
    const db = await import("../src/store/db.ts");
    const s = db.createSession("/w", "m1");
    // no usage rows at all: the 0,0,0 row is TRUE, so the zero-check must find
    // no rows and the fast path must answer 0 without rewriting the index row
    expect(db.sessionUsage(s.id)).toEqual({
      prompt: 0,
      completion: 0,
      cached: 0,
    });
    expect(db.getSession(s.id)!.prompt_tokens).toBe(0);
  });
});

describe("sessionUsage pruned marker", () => {
  test("a pruned usage row is not counted by the fast path", async () => {
    const db = await import("../src/store/db.ts");
    const s = db.createSession("/w", "m1");
    db.recordUsage(s.id, null, 100, 10);
    db.recordUsage(s.id, null, 200, 20);
    // perf constraint: the running totals on the index row are maintained by
    // recordUsage in another FILE from the one prune edits, so a physical
    // DELETE of a usage row cannot decrement them — the marker the delete
    // leaves is what forces the re-sum, otherwise the fast path would report
    // 300 forever.
    db.sessionDb(s.id).exec("DELETE FROM usage WHERE prompt_tokens = 100");
    expect(db.sessionUsage(s.id)).toEqual({
      prompt: 200,
      completion: 20,
      cached: 0,
    });
    // and the fallback repairs the row, so the next read is fast again
    expect(db.sessionUsage(s.id)).toEqual({
      prompt: 200,
      completion: 20,
      cached: 0,
    });
  });
});

describe("sessionUsage fork", () => {
  test("a fork does not inherit the prune marker its own usage cleanup tripped", async () => {
    const db = await import("../src/store/db.ts");
    const s = db.createSession("/w", "m1");
    db.recordUsage(s.id, null, 100, 10);
    // bug this pins: a fork copies the source's kv table and then empties
    // `usage`, which trips trg_usage_pruned under the SOURCE's id; the kv
    // rename that follows hands that marker to the FORK, which never pruned
    // anything. The fork's row is 0,0,0 and its usage table is empty, so the
    // marker is false and would force one pointless SUM + index write on its
    // first read.
    const fork = db.forkSession(s.id)!;
    const marker = db
      .sessionDb(fork.id)
      .query("SELECT value FROM kv WHERE session_id = ? AND key = 'usagePruned'")
      .get(fork.id);
    expect(marker).toBeNull();
    expect(db.sessionUsage(fork.id)).toEqual({
      prompt: 0,
      completion: 0,
      cached: 0,
    });
    // and the source's own history still reports on the index row
    expect(db.sessionUsage(s.id)).toEqual({
      prompt: 100,
      completion: 10,
      cached: 0,
    });
  });
});

describe("opsCount", () => {
  test("opsCount equals allOps(id).length and its plan stays on idx_ops_seq", async () => {
    const db = await import("../src/store/db.ts");
    const s = db.createSession("/w", "m1");
    expect(db.opsCount(s.id)).toBe(0);
    db.appendOps(s.id, [
      { kind: "delete", ids: [1, 2] },
      { kind: "replace", id: 3, content: "x" },
    ]);
    db.appendOps(s.id, [{ kind: "restore", ids: [1] }]);
    // perf constraint: the status bar polls opsCount on every store change; the
    // old allOps(id).length deserialised every op row
    expect(db.opsCount(s.id)).toBe(db.allOps(s.id).length);
    expect(db.opsCount(s.id)).toBe(3);

    const plan = db
      .sessionDb(s.id)
      .query("EXPLAIN QUERY PLAN SELECT COUNT(*) AS n FROM ops WHERE session_id = ?")
      .all(s.id) as { detail: string }[];
    const text = plan.map((r) => r.detail).join(" | ");
    expect(text).toContain("idx_ops_seq");
    expect(text).not.toContain("TEMP B-TREE");
  });
});
