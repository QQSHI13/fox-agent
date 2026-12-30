/**
 * Client-side protocol handling of the owner link (`src/owner/client.ts`),
 * driven against a fake owner socket so each case is deterministic.
 *
 * What this pins:
 *  - a turn that already streamed its own `done` ends with exactly ONE `done`
 *    (the daemon's `turn_end` repeats the reason; synthesizing a second one
 *    turned an aborted turn into `aborted` + `error: aborted`);
 *  - a turn the owner failed before any `done` (the `error` notification, or a
 *    queued turn dropped with only a `turn_end`) still ends with one `done`;
 *  - `waitOwnerReload` adopts the fresh link, so `config_changed` pushes keep
 *    arriving after the swap.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, type Server, type Socket } from "node:net";
import {
  startFakeProvider,
  FAKE_TEXT_REPLY,
} from "./fixtures/fake-provider.ts";

let home: string;
let srv: Server | null = null;
let sockPath: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "fox-client-"));
  sockPath = join(home, "fake-owner.sock");
});

afterEach(async () => {
  if (srv) {
    srv.close();
    srv = null;
  }
  rmSync(home, { recursive: true, force: true });
});

const provider = {
  baseUrl: "http://127.0.0.1:1",
  apiKey: "x",
  model: "m",
  provider: "openai-compatible",
};

/**
 * A fake owner that answers ping/turn and then runs `onTurn` for every turn
 * request it ACKs. `peers` collects the server-side sockets so a test can push
 * unsolicited notifications.
 */
async function startFakeOwner(
  onTurn: (
    sock: Socket,
    msg: Record<string, unknown>,
  ) => void,
): Promise<{ peers: Socket[]; turns: Record<string, unknown>[] }> {
  const peers: Socket[] = [];
  const turns: Record<string, unknown>[] = [];
  srv = createServer((sock) => {
    peers.push(sock);
    let buf = "";
    sock.on("data", (b: Buffer) => {
      buf += b.toString();
      let i: number;
      while ((i = buf.indexOf("\n")) >= 0) {
        const msg = JSON.parse(buf.slice(0, i)) as Record<string, unknown> & {
          id?: number;
          method?: string;
        };
        buf = buf.slice(i + 1);
        if (typeof msg.id !== "number") continue;
        if (msg.method === "ping") {
          sock.write(
            JSON.stringify({
              id: msg.id,
              result: { ok: true, pid: process.pid, proto: 1 },
            }) + "\n",
          );
        } else if (msg.method === "turn") {
          turns.push(msg);
          sock.write(
            JSON.stringify({ id: msg.id, result: { ok: true, proto: 1 } }) +
              "\n",
          );
          onTurn(sock, msg);
        } else {
          sock.write(
            JSON.stringify({ id: msg.id, result: { ok: true } }) + "\n",
          );
        }
      }
    });
  });
  await new Promise<void>((resolve) => srv!.listen(sockPath, resolve));
  return { peers, turns };
}

function push(sock: Socket, msg: Record<string, unknown>): void {
  sock.write(JSON.stringify(msg) + "\n");
}

async function collectTurn(
  opts: { signal?: AbortSignal } = {},
): Promise<{ type: string; reason?: string }[]> {
  const { runTurnRemote, closeOwner } = await import("../src/owner/client.ts");
  const out: { type: string; reason?: string }[] = [];
  try {
    for await (const ev of runTurnRemote(sockPath, "sess-1", provider, "hi", opts)) {
      out.push(ev as { type: string; reason?: string });
    }
  } finally {
    closeOwner();
  }
  return out;
}

describe("runTurnRemote termination", () => {
  test("an aborted turn that already streamed done ends with ONE done", async () => {
    // Regression: the daemon publishes `event done{reason:"aborted"}` and then
    // `turn_end{reason:"aborted"}`. The client synthesized a second `done`
    // from the turn_end reason, so consumers saw `aborted` followed by
    // `error: aborted` (and headless mode printed the turn twice as failed).
    await startFakeOwner((sock, msg) => {
      const turnId = msg.turnId;
      push(sock, {
        sessionId: "sess-1",
        type: "event",
        turnId,
        event: { type: "done", reason: "aborted" },
      });
      push(sock, {
        sessionId: "sess-1",
        type: "turn_end",
        turnId,
        reason: "aborted",
      });
    });
    const evs = await collectTurn();
    const dones = evs.filter((e) => e.type === "done");
    expect(dones).toHaveLength(1);
    expect(dones[0].reason).toBe("aborted");
  });

  test("a turn the owner failed before any done still ends with one done", async () => {
    // The daemon's catch path publishes `error` and no `done`; the stream must
    // still surface a terminal done so `-p`/ACP do not read it as success.
    await startFakeOwner((sock, msg) => {
      const turnId = msg.turnId;
      push(sock, {
        sessionId: "sess-1",
        type: "error",
        turnId,
        message: "error boom",
      });
      push(sock, {
        sessionId: "sess-1",
        type: "turn_end",
        turnId,
        reason: "error boom",
      });
    });
    const evs = await collectTurn();
    const dones = evs.filter((e) => e.type === "done");
    expect(dones).toHaveLength(1);
    expect(dones[0].reason).toBe("error boom");
  });

  test("a queued turn dropped by abort ends with done{reason:'aborted'}", async () => {
    // abortSession publishes only a `turn_end` for turns still in the queue —
    // no events, no done. The synthesized reason must stay `aborted`, not
    // become `error: aborted`.
    await startFakeOwner((sock, msg) => {
      const turnId = msg.turnId;
      push(sock, {
        sessionId: "sess-1",
        type: "turn_end",
        turnId,
        reason: "aborted",
      });
    });
    const evs = await collectTurn();
    const dones = evs.filter((e) => e.type === "done");
    expect(dones).toHaveLength(1);
    expect(dones[0].reason).toBe("aborted");
  });
});

describe("no in-process escape hatch", () => {
  test("FOX_AGENT_OWNER_DAEMON=0 no longer switches the daemon off", async () => {
    // There is no flag or env var to turn the owner daemon off any more: a
    // turn that can cross a socket always goes to the owner, even when the
    // old escape-hatch variable is set.
    const fake = startFakeProvider("text");
    const prevHome = process.env.FOX_AGENT_HOME;
    const prevConfig = process.env.FOX_AGENT_CONFIG;
    const prevEnv = process.env.FOX_AGENT_OWNER_DAEMON;
    try {
      const { turns } = await startFakeOwner((sock, msg) => {
        const turnId = msg.turnId;
        push(sock, {
          sessionId: "sess-1",
          type: "event",
          turnId,
          event: { type: "done", reason: "stop" },
        });
        push(sock, {
          sessionId: "sess-1",
          type: "turn_end",
          turnId,
          reason: "stop",
        });
      });
      process.env.FOX_AGENT_HOME = home;
      process.env.FOX_AGENT_CONFIG = join(home, "config.toml");
      process.env.FOX_AGENT_OWNER_DAEMON = "0";
      const db = await import("../src/store/db.ts");
      const { defaultConfig } = await import("../src/core/config.ts");
      const { runTurnRouted } = await import("../src/owner/route.ts");
      const session = db.createSession(home, "test-model");
      const config = defaultConfig({
        baseUrl: fake.baseUrl,
        apiKey: "test",
        model: "test-model",
        provider: "openai-compatible",
      });
      const seen: string[] = [];
      for await (const ev of runTurnRouted(
        session.id,
        { ...provider, baseUrl: fake.baseUrl, model: "test-model" },
        "still routed",
        undefined,
        { config, source: "owner", ownerSockPath: sockPath },
      )) {
        seen.push(ev.type);
      }
      expect(seen.at(-1)).toBe("done");
      // the owner ran it, not this process
      expect(turns).toHaveLength(1);
      db.closeAll();
    } finally {
      fake.stop();
      if (prevHome === undefined) delete process.env.FOX_AGENT_HOME;
      else process.env.FOX_AGENT_HOME = prevHome;
      if (prevConfig === undefined) delete process.env.FOX_AGENT_CONFIG;
      else process.env.FOX_AGENT_CONFIG = prevConfig;
      if (prevEnv === undefined) delete process.env.FOX_AGENT_OWNER_DAEMON;
      else process.env.FOX_AGENT_OWNER_DAEMON = prevEnv;
      (await import("../src/store/db.ts")).closeAll();
    }
  }, 30_000);
});

describe("waitOwnerReload", () => {
  test("adopts the fresh link so config_changed keeps arriving", async () => {
    // Regression: waitOwnerReload stored the new link with links.set(), so it
    // never got the config_changed listener adoptLink installs on every cached
    // link — a window that reloaded the owner stopped hearing config changes.
    const prevHome = process.env.FOX_AGENT_HOME;
    process.env.FOX_AGENT_HOME = home;
    mkdirSync(home, { recursive: true });
    const { peers } = await startFakeOwner(() => {});
    writeFileSync(
      join(home, "owner.reload"),
      JSON.stringify({ phase: "starting", pid: process.pid }),
    );
    const { waitOwnerReload, onOwnerConfigChange, closeOwner } =
      await import("../src/owner/client.ts");
    try {
      const waiting = waitOwnerReload(sockPath);
      await Bun.sleep(150);
      // the new daemon has bound and flipped the marker to `ready`
      writeFileSync(
        join(home, "owner.reload"),
        JSON.stringify({ phase: "ready", pid: process.pid }),
      );
      expect(await waiting).toBe(true);
      expect(peers.length).toBe(1);

      const seen: Record<string, unknown>[] = [];
      const off = onOwnerConfigChange((m) => seen.push(m));
      push(peers[0], { type: "config_changed", hash: "h1" });
      const deadline = Date.now() + 2_000;
      while (Date.now() < deadline && !seen.length) await Bun.sleep(20);
      expect(seen.some((m) => m.type === "config_changed")).toBe(true);
      off();
    } finally {
      closeOwner();
      if (prevHome === undefined) delete process.env.FOX_AGENT_HOME;
      else process.env.FOX_AGENT_HOME = prevHome;
    }
  }, 30_000);
});
