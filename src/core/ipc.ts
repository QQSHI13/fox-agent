/**
 * One newline-delimited JSON channel over a unix socket.
 *
 * The session owner daemon (`owner/daemon.ts`) speaks this — for turns, for
 * events and for the MCP children. The wire shape is trivial — one JSON object
 * per line, `{ id, ... }` for request/response and no `id` for unsolicited
 * notifications — so every message kind shares one implementation rather than
 * several that drift on framing, timeout or teardown behaviour.
 */
import { connect as netConnect, type Socket } from "node:net";
import { existsSync } from "node:fs";

export class Link {
  private buf = "";
  private decoder = new TextDecoder();
  private pending = new Map<number, (v: unknown) => void>();
  private nextId = 1;
  private holds = 0;
  closed = false;

  constructor(
    readonly sock: Socket,
    private onRequest?: (msg: Record<string, unknown>) => Promise<unknown>,
    /** unsolicited peer->client messages (e.g. MCP progress deltas, turn events) */
    public onEvent?: (msg: Record<string, unknown>) => void,
  ) {
    sock.on("data", (b: Buffer) => {
      this.buf += this.decoder.decode(b, { stream: true });
      let i: number;
      while ((i = this.buf.indexOf("\n")) >= 0) {
        const line = this.buf.slice(0, i);
        this.buf = this.buf.slice(i + 1);
        if (line) void this.dispatch(line).catch(() => {});
      }
    });
    sock.on("close", () => this.teardown());
    sock.on("error", () => this.teardown());
  }

  /**
   * Called once when the channel dies (peer closed, error, or local destroy).
   *
   * Pending REQUESTS already resolve with undefined on teardown, but a caller
   * waiting for an unsolicited notification (a turn event stream) has nothing
   * else to wake it — without this hook it would wait forever on a dead
   * socket.
   */
  public onClose?: () => void;

  /**
   * Multiple listeners, in registration order, each removable on its own.
   *
   * The old single `onEvent`/`onClose` slots forced every consumer to chain
   * by saving the previous function and restoring it in a `finally` — and that
   * is only correct while unsubscribes happen LIFO. An outer subscriber leaving
   * while an inner turn/progress handler sat on top left its handler installed,
   * and the inner one finishing put the unsubscribed handler back on top
   * (a dead window kept receiving events).
   */
  private eventListeners = new Set<(msg: Record<string, unknown>) => void>();
  private closeListeners = new Set<() => void>();

  /** Register a listener for unsolicited messages. Returns its unsubscribe. */
  addEventListener(fn: (msg: Record<string, unknown>) => void): () => void {
    this.eventListeners.add(fn);
    return () => {
      this.eventListeners.delete(fn);
    };
  }

  /** Register a listener for channel teardown. Returns its unsubscribe. */
  addCloseListener(fn: () => void): () => void {
    if (this.closed) {
      try {
        fn();
      } catch {}
      return () => {};
    }
    this.closeListeners.add(fn);
    return () => {
      this.closeListeners.delete(fn);
    };
  }

  private teardown() {
    if (this.closed) return;
    this.closed = true;
    for (const done of this.pending.values()) done(undefined);
    this.pending.clear();
    try {
      this.onClose?.();
    } catch {}
    for (const fn of [...this.closeListeners]) {
      try {
        fn();
      } catch {}
    }
    this.closeListeners.clear();
  }

  /**
   * Re-apply the socket's ref state from the hold count. A connected socket is
   * created unref'd (see `connectIpc`) so an idle cached link never keeps a
   * process alive; but while a request is in flight — or a caller is streaming
   * on the channel — the process MUST stay alive, or a one-shot `fox -p` would
   * exit before its own answer arrives.
   */
  private syncRef() {
    if (this.closed) return;
    const s = this.sock as unknown as { ref?: () => void; unref?: () => void };
    if (this.holds > 0) s.ref?.();
    else s.unref?.();
  }

  /** Keep the event loop alive until the returned release function is called. */
  hold(): () => void {
    this.holds++;
    this.syncRef();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.holds--;
      this.syncRef();
    };
  }

  private async dispatch(line: string) {
    let msg: Record<string, unknown> & {
      id?: number;
      result?: unknown;
      error?: unknown;
    };
    try {
      const parsed: unknown = JSON.parse(line);
      // `null`, numbers and strings are valid JSON but not messages: reading
      // `.method` off null threw inside this async function, and the unawaited
      // call turned that into an unhandled rejection that killed the process.
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
      msg = parsed as typeof msg;
    } catch {
      return; // one garbled line is one bad message, not a broken channel
    }
    // A peer REQUEST has both `method` and `id`. Both ends talk at once and
    // number their own requests from 1, so id alone cannot tell a request from
    // the reply to one: without this check a daemon->client `question` request
    // with id 1 would be swallowed as the answer to the client's own id-1 call.
    if (typeof msg.method === "string" && typeof msg.id === "number") {
      if (!this.onRequest) return;
      try {
        this.send({ id: msg.id, result: await this.onRequest(msg) });
      } catch (e) {
        this.send({ id: msg.id, error: (e as Error).message });
      }
      return;
    }
    if (typeof msg.id !== "number") {
      this.onEvent?.(msg);
      for (const fn of [...this.eventListeners]) {
        try {
          fn(msg);
        } catch {}
      }
      return;
    }
    const waiting = this.pending.get(msg.id);
    if (waiting) {
      this.pending.delete(msg.id);
      return waiting(msg.error !== undefined && msg.error !== null ? { error: String(msg.error) } : msg.result);
    }
  }

  send(obj: unknown) {
    if (this.closed) return;
    try {
      this.sock.write(JSON.stringify(obj) + "\n");
    } catch {
      this.teardown();
    }
  }

  /** fire-and-forget: no id, no reply expected (e.g. progress deltas) */
  notify(obj: Record<string, unknown>) {
    this.send(obj);
  }

  request(msg: Record<string, unknown>, timeoutMs = 0): Promise<unknown> {
    if (this.closed) return Promise.resolve(undefined);
    const id = this.nextId++;
    const release = this.hold();
    return new Promise((resolve) => {
      const finish = (v: unknown) => {
        release();
        resolve(v);
      };
      this.pending.set(id, finish);
      if (timeoutMs > 0) {
        const t = setTimeout(() => {
          if (this.pending.delete(id))
            finish({ error: `timed out after ${timeoutMs}ms` });
        }, timeoutMs);
        t.unref?.();
      }
      this.send({ ...msg, id });
    });
  }
}

/**
 * Connect one client end of an NDJSON socket; null when nothing is listening.
 *
 * `onRequest` answers requests the SERVER sends to this client (e.g. the owner
 * daemon asking the front end to show a question wizard). Without it, requests
 * are silently dropped and the server's request times out.
 */
export function connectIpc(
  sockPath: string,
  onRequest?: (msg: Record<string, unknown>) => Promise<unknown>,
): Promise<Link | null> {
  return new Promise((resolve) => {
    const sock = netConnect(sockPath);
    // `unref` so a cached socket never keeps the process alive on its own.
    // A connected socket is a referenced handle; without this the TUI could
    // finish tearing down and still never reach natural exit, because one live
    // socket remained in the event loop. I/O still works — unref only affects
    // keep-alive, and during a session stdin and the frame timer hold the loop.
    (sock as unknown as { unref?: () => void }).unref?.();
    let settled = false;
    sock.once("connect", () => {
      settled = true;
      resolve(new Link(sock, onRequest));
    });
    sock.once("error", () => {
      sock.destroy();
      if (!settled) resolve(null);
    });
  });
}

/**
 * Is a live server answering on this socket path?
 *
 * Distinguishes "another daemon owns this" from "a socket FILE is left over" —
 * the two states `existsSync` cannot tell apart. A leftover file (SIGKILL, a
 * crashed daemon) accepts no connection, so the caller may safely replace it; a
 * live one answers, and must not be displaced. The probe link is closed
 * immediately: holding it would count as a connection.
 */
export async function socketAnswers(sockPath: string): Promise<boolean> {
  if (!existsSync(sockPath)) return false;
  const link = await connectIpc(sockPath);
  if (!link) return false;
  link.sock.destroy();
  return true;
}
