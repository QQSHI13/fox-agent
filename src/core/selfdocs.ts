/**
 * Agent-facing self-documentation: the docs under `docs/agent/` embedded into
 * the binary at build time and materialized as REAL FILES under
 * `agentHome()/docs/` at startup.
 *
 * Why materialize instead of just embedding: the agent explains fox-agent by
 * READING these files with its ordinary `read` tool — that is pi's mechanism
 * (system-prompt routing section → files on disk) and it needs paths that
 * exist. A compiled bun binary has no package dir to read from, so the text
 * rides inside the binary (explicit `with { type: "text" }` imports — bun has
 * no import.meta.glob) and is written out, fingerprint-stamped: when the
 * embedded text changes, the dir is wiped and rewritten, so files never
 * contradict the binary that serves them. See `docsFingerprint` for why the
 * stamp hashes content and does not trust the version number alone.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "fs";
import { createHash } from "node:crypto";
import { join } from "path";
import { agentHome } from "../core/paths.ts";
import { VERSION as version } from "../core/version.ts";
import hacking from "../../docs/agent/hacking.md" with { type: "text" };
import index from "../../docs/agent/index.md" with { type: "text" };
import config from "../../docs/agent/config.md" with { type: "text" };
import plugins from "../../docs/agent/plugins.md" with { type: "text" };
import tools from "../../docs/agent/tools.md" with { type: "text" };
import sessionsAcp from "../../docs/agent/sessions-acp.md" with { type: "text" };
import themesTui from "../../docs/agent/themes-tui.md" with { type: "text" };

const EMBEDDED: Record<string, string> = {
  index,
  hacking,
  config,
  plugins,
  tools,
  "sessions-acp": sessionsAcp,
  "themes-tui": themesTui,
};

/** docs/agent/<name>.md → content, keyed by bare file name ("config"). */
export function agentDocs(): Record<string, string> {
  return EMBEDDED;
}

/** Materialized root — where the agent should be told to read. */
export function agentDocsDir(): string {
  return join(agentHome(), "docs");
}

/**
 * Fingerprint of the embedded doc set: the binary version plus a hash of every
 * doc's text.
 *
 * The version alone is NOT enough, and relying on it shipped a real bug: A2A was
 * deleted on 2026-11-01 (commit ff030e7) with no version bump, so a running 0.7.0
 * binary saw its stamp match and kept serving a `sessions-acp.md` that still
 * documented `fox --a2a` and `url = "..."` delegation. Any doc edit that lands
 * without a release was invisible to every already-installed binary. Hashing the
 * content makes the freshness check answer the question it claims to answer —
 * "do the files on disk match the docs compiled into this binary?" — regardless
 * of whether anyone bumped a version.
 */
function docsFingerprint(): string {
  const h = createHash("sha256").update(version);
  for (const name of Object.keys(EMBEDDED).sort()) {
    // length-prefixed so a shifted boundary between two docs cannot collide
    h.update(`\u0000${name}\u0000${EMBEDDED[name].length}\u0000`);
    h.update(EMBEDDED[name]);
  }
  return `v${version} ${h.digest("hex").slice(0, 32)}`;
}

/**
 * `docsFingerprint()` memoized for the process.
 *
 * Its only inputs are compile-time constants (the embedded text and the
 * version), so it can never change under a running process — yet it was
 * re-hashed on every call, i.e. once per turn step, since `ensureAgentDocs` runs
 * from `buildSystemPrompt`. Measured 121 us of the 222 us it cost.
 */
let fingerprint: string | undefined;
function cachedDocsFingerprint(): string {
  if (fingerprint === undefined) fingerprint = docsFingerprint();
  return fingerprint;
}

/**
 * Per-directory record of the last VERIFIED doc set: what the content check
 * already proved, so an unchanged dir does not have to be re-read and re-decoded
 * (43 KB, 71 us) on every turn step.
 *
 * The steady state becomes a stat() per file. Any change at all — a rewritten
 * doc, a deleted file, a touched stamp — moves a size or an mtime and falls
 * straight through to the content verification below, which is still the
 * authority; this map only remembers that verification's answer.
 */
let verified: {
  dir: string;
  fingerprint: string;
  stats: string;
} | undefined;

/** `<size>:<mtimeMs>` per file in a directory, or "" when any is missing. */
function statSignature(dir: string, names: readonly string[]): string {
  const parts: string[] = [];
  for (const f of names) {
    try {
      const st = statSync(join(dir, f));
      parts.push(`${st.size}:${st.mtimeMs}`);
    } catch {
      return "";
    }
  }
  return parts.join(",");
}

/**
 * Write the embedded docs to `agentHome()/docs/`. A stamp file carrying the
 * fingerprint above forces a rewrite whenever the embedded text (or the version)
 * changes; same fingerprint + all files present = no writes (the common case —
 * this runs per system-prompt build, so its steady state must be cheap).
 *
 * Two costs live here, and both are kept:
 *
 *  - the FINGERPRINT is a process constant, so it is hashed once (see
 *    `cachedDocsFingerprint`);
 *  - the VERIFICATION stays content-based, because a stamp naming the right
 *    version says nothing about what is actually on disk — a tampered or
 *    half-written doc used to be served as authoritative forever. What is
 *    memoized is the ANSWER, keyed on the directory plus the stat signature of
 *    every file: an unchanged dir costs eight stat()s, and anything that edits,
 *    truncates or deletes a file moves that signature and re-runs the full
 *    content compare (which is still what decides fresh vs rewrite).
 */
export function ensureAgentDocs(): string {
  const dir = agentDocsDir();
  const expected = cachedDocsFingerprint();
  const names = [...Object.keys(EMBEDDED).map((n) => `${n}.md`), ".version"];
  const sig = statSignature(dir, names);
  if (
    sig &&
    verified &&
    verified.dir === dir &&
    verified.fingerprint === expected &&
    verified.stats === sig
  )
    return dir;
  try {
    const stamp = join(dir, ".version");
    // Verify content, not just existence: a tampered or half-written doc with
    // a matching stamp was served as authoritative forever. Seven small files
    // read synchronously is cheap next to the correctness claim.
    const fresh =
      existsSync(stamp) &&
      readFileSync(stamp, "utf-8").trim() === expected &&
      Object.entries(EMBEDDED).every(([name, content]) => {
        const p = join(dir, `${name}.md`);
        try {
          return readFileSync(p, "utf-8") === content;
        } catch {
          return false;
        }
      });
    if (fresh) {
      verified = { dir, fingerprint: expected, stats: statSignature(dir, names) };
      return dir;
    }
    // stale or partial: replace wholesale — a doc removed from the source tree
    // must not linger on disk claiming to be current
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    for (const [name, content] of Object.entries(EMBEDDED)) {
      writeFileSync(join(dir, `${name}.md`), content);
    }
    writeFileSync(stamp, expected + "\n");
    verified = { dir, fingerprint: expected, stats: statSignature(dir, names) };
    return dir;
  } catch {
    // docs are a convenience — a read-only home must not break startup
    return agentDocsDir();
  }
}
