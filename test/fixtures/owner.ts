/**
 * Cleanly shut down the owner daemon that a test spawned for `home`.
 *
 * Replaces `killProcs(join(home, "owner.sock"))`: on Windows `procsMatching`
 * spawned PowerShell to scan every command line (~1.4 s per test), and a
 * killed daemon's SQLite/socket handles stayed held for a moment — or, when
 * the match missed, forever, leaking the directory with EBUSY.
 *
 * The owner's `shutdown` RPC closes its MCP children and language servers and
 * exits the process. We connect over the socket with NO spawned process, ask
 * for shutdown, wait until the socket stops answering, then release this
 * process's own store handles and remove the temp home.
 */
import { join } from "node:path";
import { existsSync } from "node:fs";
import { connectIpc } from "../../src/core/ipc.ts";
import { removeTmp } from "./tmp.ts";
import { procsMatching, killPid } from "./proc.ts";

async function answers(sockPath: string): Promise<boolean> {
  const link = await connectIpc(sockPath);
  if (!link) return false;
  try {
    const r = (await link.request({ method: "ping" }, 300)) as
      | { ok?: boolean }
      | undefined;
    return r?.ok === true;
  } catch {
    return false;
  } finally {
    try {
      link.sock.destroy();
    } catch {}
  }
}

export async function stopOwner(home: string): Promise<void> {
  const sockPath = join(home, "owner.sock");
  if (await answers(sockPath)) {
    const link = await connectIpc(sockPath);
    if (link) {
      try {
        await link.request({ method: "shutdown" }, 1_000);
      } catch {}
      try {
        link.sock.destroy();
      } catch {}
    }
    // shutdown exits asynchronously (10 ms timer + child cleanup); wait for
    // the socket to stop answering, bounded at 3 s
    const deadline = Date.now() + 3_000;
    while (Date.now() < deadline) {
      if (!(await answers(sockPath))) break;
      await Bun.sleep(50);
    }
  }
  try {
    const { closeOwner } = await import("../../src/owner/client.ts");
    closeOwner();
  } catch {}
  try {
    const { closeAll } = await import("../../src/store/db.ts");
    closeAll();
  } catch {}
  // Any daemon still alive for this home (e.g. one mid-spawn when answers()
  // ran) holds handles inside it: last-resort kill by socket path in argv.
  if (existsSync(home)) {
    for (const { pid } of procsMatching(sockPath)) killPid(pid);
  }
  removeTmp(home);
}
