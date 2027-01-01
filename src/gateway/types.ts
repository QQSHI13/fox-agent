/**
 * Shared types between the owner daemon and the in-daemon web gateway.
 *
 * The gateway never creates its own turn loop, steer state or session lock:
 * it talks to the daemon's `TurnOwner` and turn queue directly through
 * `GatewayBridge`, in the same process.
 */
import type { Config, GatewayConfig } from "../core/config.ts";
import type { ProviderConfig } from "../providers/types.ts";
import type { UiBridge } from "../core/ui.ts";
import type { TurnOwner } from "../loop/steer.ts";
import type { DaemonConfigController } from "../owner/config.ts";

export interface GatewayStatus {
  running: boolean;
  port?: number;
  hostname?: string;
  /** Bare base URL (`http://host:port`). */
  url?: string;
  /** Browser entry URL — `/` with `?token=` when auth is on. */
  entryUrl?: string;
  clients: number;
  startedAt?: number;
}

export interface GatewayController {
  start(opts?: {
    port?: number;
    hostname?: string;
    config?: GatewayConfig;
  }): Promise<GatewayStatus>;
  stop(): Promise<GatewayStatus>;
  status(): GatewayStatus;
  onConfigChange(next?: GatewayConfig): void;
  close(): Promise<void>;
}

export interface GatewayBridge {
  /** Broadcast a daemon event on `sessionId` to every subscriber (socket + in-process). */
  publish(sessionId: string, payload: Record<string, unknown>): void;
  /** In-process pub/sub registry: gateway subscribes per session and fans out to its WS clients. */
  localSubs: Map<string, Set<(payload: Record<string, unknown>) => void>>;
  /** The daemon's single `TurnOwner` (steer, abort, running state). */
  owner: TurnOwner;
  /** Shared turn queue entry — identical to socket `method: "turn"`. */
  enqueueTurn(args: {
    turnId?: string;
    sessionId: string;
    text: string;
    msg?: Record<string, unknown>;
    ui?: UiBridge;
  }): { turnId: string; queued: number };
  /** Install this process's host for steered/continuation turns; returns a disposer that only detaches if still current. */
  attachSessionHost(opts: {
    sessionId: string;
    provider: () => ProviderConfig;
    config: () => Config | undefined;
    ui?: UiBridge;
    excludeTools?: string[];
  }): () => void;
  detachSessionHost(sessionId: string): void;
  /** Abort running turn and clear queued turns on `sessionId`. */
  abortSession(sessionId: string): boolean;
  /** The daemon's live global config controller (`cfg.configFor(cwd)`, `cfg.set`). */
  config: DaemonConfigController;
  activeTurnCount(): number;
  /** Turns waiting in the daemon's queue for a session (0 when unknown). */
  queuedCount?(sessionId: string): number;
}
