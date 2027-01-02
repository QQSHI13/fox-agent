/**
 * Remove a temp directory from a test WITHOUT failing on Windows.
 *
 * `rmSync(dir, { recursive: true, force: true })` throws `EBUSY: resource busy
 * or locked` on win32 when the directory still holds a file another handle has
 * open — a SQLite `-wal`/`-shm` the test's own `bun:sqlite` connection still
 * holds, or a child the test just SIGKILLed whose handle the OS has not
 * released yet. The window is milliseconds, so a retry succeeds; POSIX unlinks
 * an open file without a fight, which is why this only ever surfaced on
 * Windows (many suites, e.g. every owner-daemon test removing its
 * `fox-owner-*` home).
 *
 * `maxRetries`/`retryDelay` are Bun's own retry options (same as Node's on
 * Windows); the outer loop is for the case where even those all land inside the
 * busy window.
 *
 * Never throws: a leftover temp dir is a cleanliness problem, and a failing
 * `afterEach` would mask the real test result. It reports the failure once on
 * stderr so a leak is still visible.
 */
import { rmSync } from "node:fs";

/**
 * Close any still-open store handles so their files can be unlinked.
 *
 * A test whose `afterEach` never called `db.closeAll()` leaves its session db
 * open — harmless on POSIX (unlink works on an open file) but on win32 the
 * directory cannot be removed: "EBUSY: resource busy or locked, rm '…'" with
 * nothing else holding it. Called only after a removal has already failed, and
 * via require, so tests that do not touch the store never load it for this.
 */
function releaseHandles(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const db = require("../../src/store/db.ts") as {
      closeAll?: () => void;
    };
    db.closeAll?.();
  } catch {}
}

export function removeTmp(path: string): void {
  let released = false;
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      rmSync(path, {
        recursive: true,
        force: true,
        maxRetries: 20,
        retryDelay: 25,
      });
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException)?.code;
      // only the transient win32 codes are worth retrying; anything else is a
      // real problem (a path that is a file where a dir is expected, EACCES on
      // someone else's file) and the retry would just stall the suite
      if (code !== "EBUSY" && code !== "EPERM" && code !== "EEXIST") {
        process.stderr.write(`removeTmp: ${path}: ${(e as Error).message}\n`);
        return;
      }
      if (!released) {
        released = true;
        releaseHandles();
      }
      Bun.sleepSync(50);
    }
  }
  try {
    rmSync(path, { recursive: true, force: true });
  } catch (e) {
    process.stderr.write(`removeTmp: gave up on ${path}: ${(e as Error).message}\n`);
  }
}
