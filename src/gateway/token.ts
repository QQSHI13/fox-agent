/**
 * Gateway authentication token resolution.
 *
 * Auth is ON by default: when `[gateway] authToken` is unset, a random token
 * is generated once and persisted 0600 under FOX_AGENT_HOME (`gateway-token`),
 * so every restart of the daemon keeps the same credential and `fox gateway`
 * can print the URL that carries it. `[gateway] noAuth = true` is the explicit
 * opt-out, and it is refused on a non-loopback bind.
 */
import { randomBytes } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { agentHome } from "../core/paths.ts";
import type { GatewayConfig } from "../core/config.ts";

export function gatewayTokenPath(): string {
  return join(agentHome(), "gateway-token");
}

const cache = new Map<string, string>();

/** The persisted token, generated + stored 0600 on first use. */
export function persistedGatewayToken(): string {
  const p = gatewayTokenPath();
  const hit = cache.get(p);
  if (hit) return hit;
  try {
    const t = readFileSync(p, "utf8").trim();
    if (t.length >= 32) {
      cache.set(p, t);
      return t;
    }
  } catch {}
  const t = randomBytes(24).toString("hex");
  mkdirSync(agentHome(), { recursive: true });
  writeFileSync(p, `${t}\n`, { mode: 0o600 });
  try {
    chmodSync(p, 0o600);
  } catch {}
  cache.set(p, t);
  return t;
}

/** True for a host bind that is only reachable from this machine. */
export function isLoopbackHost(host: string): boolean {
  const h = host.trim().toLowerCase();
  return (
    h === "127.0.0.1" ||
    h === "localhost" ||
    h === "::1" ||
    h === "[::1]" ||
    h === "0:0:0:0:0:0:0:1" ||
    h.startsWith("127.")
  );
}

/**
 * The token a listener must present, or undefined when auth is explicitly
 * turned off. `noAuth` wins over `authToken` so the opt-out is absolute; a
 * non-loopback bind with no token is refused by the server, not here.
 */
export function effectiveAuthToken(g: GatewayConfig | undefined): string | undefined {
  if (g?.noAuth === true) return undefined;
  const explicit = g?.authToken?.trim();
  if (explicit) return explicit;
  return persistedGatewayToken();
}
