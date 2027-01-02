/**
 * The durable turn markers (`src/owner/inflight.ts`).
 *
 * They are the only files in the agent home that carry secrets verbatim: the
 * queue marker holds the client's wire `msg` (provider config, `apiKey`) and
 * the inflight marker the user's prompt. Both must be owner-only on disk, the
 * same way `config.toml` is.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeTmp } from "./fixtures/tmp.ts";

// NTFS has no POSIX permission bits: `statSync().mode` reports the ACL-derived
// value (0666 for a file created with mode 0600), so the 0600 assertions are
// only meaningful on a POSIX filesystem. The code under test still calls
// chmod; it is simply unobservable here.
const WIN = process.platform === "win32";

let home: string;
let prevHome: string | undefined;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "fox-inflight-"));
  prevHome = process.env.FOX_AGENT_HOME;
  process.env.FOX_AGENT_HOME = home;
});

afterEach(() => {
  if (prevHome === undefined) delete process.env.FOX_AGENT_HOME;
  else process.env.FOX_AGENT_HOME = prevHome;
  removeTmp(home);
});

const mode = (p: string) => statSync(p).mode & 0o777;

describe("inflight markers", () => {
  test.skipIf(WIN)("the inflight marker is owner-only (0600)", async () => {
    const { recordInflight, clearInflight } =
      await import("../src/owner/inflight.ts");
    recordInflight({
      sessionId: "s1",
      turnId: "t1",
      text: "secret prompt",
      startedAt: Date.now(),
    });
    expect(mode(join(home, "inflight", "s1.json"))).toBe(0o600);
    clearInflight("s1");
  });

  test.skipIf(WIN)("the queue marker holding the provider apiKey is owner-only (0600)", async () => {
    // Regression: writeJson used the default umask, so the queue file — which
    // carries the whole wire msg including provider.apiKey — landed 0644.
    const { recordQueue, clearQueue } = await import("../src/owner/inflight.ts");
    recordQueue("s1", [
      {
        sessionId: "s1",
        turnId: "t1",
        text: "hello",
        msg: { provider: { apiKey: "sk-secret" } },
      },
    ]);
    expect(mode(join(home, "inflight", "queue", "s1.json"))).toBe(0o600);
    clearQueue("s1");
  });

  test.skipIf(WIN)("a stale world-readable temp file is replaced, not published as-is", async () => {
    const { recordInflight } = await import("../src/owner/inflight.ts");
    const dir = join(home, "inflight");
    const tmp = join(dir, `s1.json.${process.pid}.tmp`);
    await Bun.write(tmp, "{}");
    // a crash mid-write can leave the temp behind at the old 0644 mode
    const { chmodSync } = await import("node:fs");
    chmodSync(tmp, 0o644);
    recordInflight({
      sessionId: "s1",
      turnId: "t1",
      text: "x",
      startedAt: Date.now(),
    });
    expect(mode(join(dir, "s1.json"))).toBe(0o600);
  });
});
