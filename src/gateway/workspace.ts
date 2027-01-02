/**
 * Read-only git inspection for the gateway's Review / Changes panel (Codex-style
 * `N files changed  +A  −D` header, per-file rows, expandable diffs).
 *
 * Shell-free `git` invocations with array args, timeouts, and bounded output.
 * Never runs mutating git commands.
 */
import { execFile } from "node:child_process";
import { readdirSync, realpathSync, statSync } from "node:fs";
import { join, resolve, relative, sep } from "node:path";
import { promisify } from "node:util";

const execFileP = promisify(execFile);

/** `/dev/null` is not a path on Windows; NUL is. */
const DEV_NULL = process.platform === "win32" ? "NUL" : "/dev/null";

function git(cwd: string, args: string[], timeoutMs = 4000): Promise<string> {
  return execFileP("git", args, {
    cwd,
    timeout: timeoutMs,
    maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_OPTIONAL_LOCKS: "0" },
  })
    .then((r) => r.stdout)
    .catch((e) => {
      const err = e as { stdout?: string };
      if (typeof err.stdout === "string") return err.stdout;
      throw e;
    });
}

/** Repo root of a cwd, or null when cwd is not inside a git work tree. */
async function repoRootOf(cwd: string): Promise<string | null> {
  try {
    const root = (await git(cwd, ["rev-parse", "--show-toplevel"])).trim();
    return root || null;
  } catch {
    return null;
  }
}

export interface WorkspaceFileChange {
  path: string;
  additions: number;
  deletions: number;
  status: string;
}

export interface WorkspaceInfo {
  git: boolean;
  branch: string | null;
  repoRoot: string | null;
  files: WorkspaceFileChange[];
  additions: number;
  deletions: number;
}

export async function workspaceInfo(cwd: string): Promise<WorkspaceInfo> {
  try {
    const root = await repoRootOf(cwd);
    if (!root) return { git: false, branch: null, repoRoot: null, files: [], additions: 0, deletions: 0 };
    let branch = "";
    try {
      branch = (await git(root, ["branch", "--show-current"])).trim();
      if (!branch) branch = (await git(root, ["rev-parse", "--short", "HEAD"])).trim();
    } catch {
      branch = "HEAD";
    }
    // Status porcelain v1 with -z: NUL-separated, paths unquoted (so names
    // with spaces/non-ASCII match the numstat keys instead of being C-quoted).
    const porcelain = await git(root, ["status", "--porcelain=v1", "-z"]);
    const numstat = await git(root, ["diff", "--numstat", "HEAD"]).catch(() => "");
    const statMap = new Map<string, { a: number; d: number }>();
    for (const line of numstat.split("\n")) {
      const m = /^(\d+|-)\t(\d+|-)\t(.+)$/.exec(line);
      if (m) statMap.set(unescapeQuoted(m[3]!), { a: Number(m[1]) || 0, d: Number(m[2]) || 0 });
    }
    const files: WorkspaceFileChange[] = [];
    let additions = 0;
    let deletions = 0;
    const entries = porcelain.split("\0").filter((e) => e.length > 2);
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i]!;
      const status = entry.slice(0, 2).trim();
      const p = entry.slice(3);
      // Renames/copies carry the original path as the NEXT NUL-field.
      if (entry[0] === "R" || entry[0] === "C" || entry[1] === "R" || entry[1] === "C") i++;
      if (status === "??") {
        // Untracked: --no-index numstat against /dev/null counts its lines.
        const out = await git(root, ["diff", "--no-index", "--numstat", DEV_NULL, p], 2000).catch(() => "");
        const m = /^(\d+|-)\t(\d+|-)\t/.exec(out);
        statMap.set(p, { a: Number(m?.[1]) || 0, d: Number(m?.[2]) || 0 });
      }
      const st = statMap.get(p) ?? { a: 0, d: 0 };
      additions += st.a;
      deletions += st.d;
      files.push({ path: p, additions: st.a, deletions: st.d, status });
    }
    return { git: true, branch: branch || null, repoRoot: root, files, additions, deletions };
  } catch {
    return { git: false, branch: null, repoRoot: null, files: [], additions: 0, deletions: 0 };
  }
}

/** Undo git's C-style quoting (`"a\303\251 b"`) for numstat paths. */
function unescapeQuoted(p: string): string {
  if (!p.startsWith('"') || !p.endsWith('"')) return p;
  const body = p.slice(1, -1);
  const bytes: number[] = [];
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "\\" && i + 1 < body.length) {
      const n = body[i + 1]!;
      if (/[0-7]/.test(n)) {
        bytes.push(parseInt(body.slice(i + 1, i + 4), 8));
        i += 3;
      } else {
        const map: Record<string, number> = { n: 10, t: 9, r: 13, '"': 34, "\\": 92 };
        bytes.push(map[n] ?? n.charCodeAt(0));
        i++;
      }
    } else {
      bytes.push(body.charCodeAt(i));
    }
  }
  return Buffer.from(bytes).toString("utf8");
}

export interface TreeEntry {
  name: string;
  path: string;
  dir: boolean;
}

/** One directory level for the Review panel's Files tree (path confined to `cwd`). */
export function workspaceTree(cwd: string, subdir = ""): TreeEntry[] {
  const root = resolve(cwd);
  const target = resolve(root, subdir);
  if (target !== root && !target.startsWith(root + sep)) throw new Error("path outside workspace");
  const skip = new Set([".git", "node_modules", "dist", "build", ".next", ".cache", "__pycache__"]);
  const entries = readdirSync(target, { withFileTypes: true });
  const out: TreeEntry[] = [];
  for (const e of entries) {
    if (skip.has(e.name)) continue;
    const full = join(target, e.name);
    let isDir = e.isDirectory();
    try {
      if (e.isSymbolicLink()) {
        // A symlink pointing outside the root must not be listed as a
        // traversable directory (following it escaped the workspace).
        const real = realpathSync(full);
        if (real !== root && !real.startsWith(root + sep)) continue;
        isDir = statSync(full).isDirectory();
      }
    } catch {}
    out.push({
      name: e.name,
      path: relative(root, full).split(sep).join("/"),
      dir: isDir,
    });
  }
  out.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1));
  return out.slice(0, 300);
}

export async function workspaceDiff(cwd: string, filePath?: string): Promise<{ diff: string }> {
  if (filePath && (filePath.startsWith("-") || filePath.includes("\0"))) throw new Error("invalid path");
  // Resolve the GIT ROOT, not the caller-supplied cwd: `git diff --no-index
  // /dev/null <path>` below reads any path it is given, so a request with
  // cwd:"/" and path:"etc/passwd" would otherwise read arbitrary files. A
  // non-repo cwd has no diff at all.
  const root = await repoRootOf(cwd);
  if (!root) return { diff: "" };
  if (filePath) {
    const realRoot = (() => { try { return realpathSync(root); } catch { return resolve(root); } })();
    const target = resolve(realRoot, filePath);
    if (target !== realRoot && !target.startsWith(realRoot + sep))
      throw new Error("path outside workspace");
    filePath = relative(realRoot, target);
  }
  const args = ["diff", "--no-color", "--unified=3"];
  if (filePath) args.push("--", filePath);
  else args.push("HEAD");
  let diff: string;
  try {
    diff = await git(root, args, 6000);
  } catch {
    diff = await git(root, ["diff", "--no-color"]).catch(() => "");
  }
  if (filePath) {
    // Also show untracked file contents as additions (like Codex does)
    try {
      const p = filePath;
      diff +=
        (await git(root, ["diff", "--no-color", "--no-index", DEV_NULL, p], 4000)) || "";
    } catch (e) {
      const out = (e as { stdout?: string })?.stdout;
      if (out) diff += out;
    }
  }
  if (diff.length > 400_000) diff = diff.slice(0, 400_000) + "\n… (diff truncated)";
  return { diff };
}
