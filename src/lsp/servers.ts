import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { findUp } from "../core/discovery.ts";

/**
 * Which language server handles which file, and where its project root is.
 *
 * The three built-ins are detected on `PATH` — nothing is spawned unless the
 * user already installed it, so this feature is silent rather than surprising on
 * a machine without a server. `[lsp.*]` in `fox-agent.toml` adds or overrides any of
 * them.
 */
export interface LspServerConfig {
  command: string;
  args?: string[];
  env?: Record<string, string>;
  /** file extensions this server handles, with the leading dot */
  extensions: string[];
  /** filenames that mark this server's project root, nearest-first */
  rootMarkers?: string[];
}

/**
 * Built-in servers, by name.
 *
 * `typescript-language-server` is the one verified end to end against this repo
 * (initialize 252ms, first diagnostics ~4.8s cold, ~500ms warm). pyright and
 * rust-analyzer follow the same `--stdio`/stdio contract and the same
 * `publishDiagnostics` flow, but they are not installed here and so ship
 * unexercised — if one misbehaves, the failure is contained: an unreachable or
 * broken server degrades to "no diagnostics", never to a failed edit.
 */
export const BUILTIN_SERVERS: Record<string, LspServerConfig> = {
  typescript: {
    command: "typescript-language-server",
    args: ["--stdio"],
    extensions: [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"],
    rootMarkers: ["tsconfig.json", "jsconfig.json", "package.json"],
  },
  pyright: {
    command: "pyright-langserver",
    args: ["--stdio"],
    extensions: [".py", ".pyi"],
    rootMarkers: [
      "pyproject.toml",
      "setup.py",
      "setup.cfg",
      "requirements.txt",
    ],
  },
  rust: {
    command: "rust-analyzer",
    extensions: [".rs"],
    rootMarkers: ["Cargo.toml"],
  },
};

/** LSP `languageId` for a path. Servers use it to pick a parser. */
export function languageId(path: string): string {
  switch (extname(path)) {
    case ".ts":
    case ".mts":
    case ".cts":
      return "typescript";
    case ".tsx":
      return "typescriptreact";
    case ".jsx":
      return "javascriptreact";
    case ".js":
    case ".mjs":
    case ".cjs":
      return "javascript";
    case ".py":
    case ".pyi":
      return "python";
    case ".rs":
      return "rust";
    default:
      return "plaintext";
  }
}

/**
 * The workspace's own `typescript` install (nearest node_modules), by version.
 *
 * TS 7 (the native Go compiler) ships its own LSP (`tsc --lsp --stdio`) and no
 * `tsserver.js`, so `typescript-language-server` — which drives the classic JS
 * tsserver — cannot start against it at all. The workspace's major version is
 * what decides which of the two applies; reading package.json is cheap and
 * needs no probe spawn on every edit.
 */
function workspaceTypescript(
  fromDir: string,
): { pkgDir: string; major: number } | null {
  const pkg = findUp(fromDir, [
    join("node_modules", "typescript", "package.json"),
  ]);
  if (!pkg) return null;
  try {
    const version = (
      JSON.parse(readFileSync(pkg, "utf8")) as { version?: unknown }
    ).version;
    const major = Number(
      typeof version === "string" ? version.split(".")[0] : NaN,
    );
    if (!version || !Number.isFinite(major)) return null;
    return { pkgDir: dirname(pkg), major };
  } catch {
    return null;
  }
}

/**
 * TS 7+ native language server for a workspace that has one installed, or null.
 *
 * Its diagnostics are PULL (`textDocument/diagnostic`); the client reads the
 * `diagnosticProvider` capability from `initialize` and asks instead of waiting
 * for an unsolicited publish.
 */
function nativeTypescript(
  fromDir: string,
): { name: string; cfg: LspServerConfig } | null {
  const ws = workspaceTypescript(fromDir);
  if (!ws || ws.major < 7) return null;
  // TS 7 ships `bin/tsc` as a `#!/usr/bin/env node` shim that re-execs the real
  // binary from the platform package. Spawning the shim directly fails on
  // win32 (no shebang, no node on PATH, and it is not an .exe), so prefer the
  // native executable, resolved through the package's REAL path — a project
  // that symlinks `node_modules/typescript` has no `@typescript` sibling.
  let realPkgDir = ws.pkgDir;
  try {
    realPkgDir = realpathSync(ws.pkgDir);
  } catch {}
  const native = join(
    realPkgDir,
    "..",
    "@typescript",
    `typescript-${process.platform}-${process.arch}`,
    "lib",
    process.platform === "win32" ? "tsc.exe" : "tsc",
  );
  const bin = existsSync(native) ? native : join(ws.pkgDir, "bin", "tsc");
  if (!existsSync(bin)) return null;
  const base = BUILTIN_SERVERS.typescript;
  return {
    name: "typescript",
    cfg: {
      command: bin,
      args: ["--lsp", "--stdio"],
      extensions: base.extensions,
      rootMarkers: base.rootMarkers,
    },
  };
}

/**
 * Resolve the server for a file, or null if none handles that extension.
 *
 * Config entries are consulted before built-ins so a project can point at a
 * pinned binary (`vtsls`, a workspace-local `pyright`) without fox-agent second-guessing
 * it; a config entry is used even if the command is not on `PATH`, because the
 * user naming it explicitly is a stronger signal than our detection, and the
 * spawn failure it produces is visible and specific.
 */
export function serverFor(
  path: string,
  configured: Record<string, LspServerConfig> = {},
  onPath: (cmd: string) => boolean = commandExists,
): { name: string; cfg: LspServerConfig } | null {
  const ext = extname(path);
  if (!ext) return null;
  for (const [name, cfg] of Object.entries(configured)) {
    if (cfg.extensions?.includes(ext)) return { name, cfg };
  }
  // The workspace's own TS 7 install outranks the classic server on PATH: no
  // tsserver.js exists in TS 7, so typescript-language-server would fail to
  // start against it anyway.
  const native = nativeTypescript(dirname(path));
  if (native && native.cfg.extensions.includes(ext)) return native;
  for (const [name, cfg] of Object.entries(BUILTIN_SERVERS)) {
    if (cfg.extensions.includes(ext) && onPath(cfg.command))
      return { name, cfg };
  }
  return null;
}

/**
 * The project root to initialize a server at: the nearest ancestor holding one
 * of its markers, else the file's own directory.
 *
 * This matters more than it looks. `typescript-language-server` reports **zero
 * diagnostics, with no error at all**, for a file outside the `include` of the
 * tsconfig it loaded — measured, not assumed. Rooting at the wrong directory
 * therefore does not fail loudly; it silently reports that everything is fine.
 */
export function projectRoot(file: string, cfg: LspServerConfig): string {
  const dir = dirname(file);
  const marker = cfg.rootMarkers?.length ? findUp(dir, cfg.rootMarkers) : null;
  return marker ? dirname(marker) : dir;
}

/**
 * `PATH` lookup without spawning anything.
 *
 * Windows differs in two ways that each silently hid every language server
 * there: `PATH` is `;`-separated (splitting on `:` broke every entry), and a
 * command is stored with an extension from `PATHEXT` (`typescript-language-server`
 * is not a file — `typescript-language-server.cmd` is). A bare name also has to
 * be resolved from the same list, so the splitter is per-platform.
 */
export function commandExists(cmd: string): boolean {
  if (cmd.includes("/") || cmd.includes("\\")) return existsSync(cmd);
  const win = process.platform === "win32";
  return lookupOnPath(
    cmd,
    process.env.PATH ?? "",
    win ? ";" : ":",
    win
      ? (process.env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD")
          .split(";")
          .filter(Boolean)
          .concat([""])
      : [""],
  );
}

/** The PATH walk behind `commandExists`, parameterized so a test can drive the win32 shape from any host. */
export function lookupOnPath(
  cmd: string,
  pathEnv: string,
  sep: string,
  extensions: string[],
  exists: (p: string) => boolean = existsSync,
): boolean {
  for (const dir of pathEnv.split(sep)) {
    if (!dir) continue;
    for (const ext of extensions) {
      if (exists(join(dir, cmd + ext))) return true;
    }
  }
  return false;
}
