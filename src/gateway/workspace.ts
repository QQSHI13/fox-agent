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
    const root = (await git(cwd, ["rev-parse", "--show-toplevel"])).trim();
    if (!root) return { git: false, branch: null, repoRoot: null, files: [], additions: 0, deletions: 0 };
    let branch = "";
    try {
      branch = (await git(root, ["branch", "--show-current"])).trim();
      if (!branch) branch = (await git(root, ["rev-parse", "--short", "HEAD"])).trim();
    } catch {
      branch = "HEAD";
    }
    // Status porcelain v1 — includes untracked files
    const porcelain = await git(root, ["status", "--porcelain=v1"]);
    const numstat = await git(root, ["diff", "--numstat", "HEAD"]).catch(() => "");
    const statMap = new Map<string, { a: number; d: number }>();
    for (const line of numstat.split("\n")) {
      const m = /^(\d+|-)\t(\d+|-)\t(.+)$/.exec(line);
      if (m) statMap.set(m[3]!, { a: Number(m[1]) || 0, d: Number(m[2]) || 0 });
    }
    const files: WorkspaceFileChange[] = [];
    let additions = 0;
    let deletions = 0;
    for (const line of porcelain.split("\n")) {
      if (!line.trim()) continue;
      const status = line.slice(0, 2).trim();
      let p = line.slice(3).trim();
      if (p.includes(" -> ")) p = p.split(" -> ").pop()!;
      if (status === "??") {
        // Untracked: count lines cheaply for display via --no-index numstat on empty
        statMap.set(p, { a: 0, d: 0 });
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
  // Confine the asked-for path to the workspace: `git diff --no-index /dev/null
  // <path>` below reads any path it is given, including `../secret` or an
  // absolute one, so without this the Review panel could read arbitrary files.
  if (filePath) {
    const root = resolve(cwd);
    const target = resolve(root, filePath);
    if (target !== root && !target.startsWith(root + sep))
      throw new Error("path outside workspace");
    filePath = relative(root, target);
  }
  const args = ["diff", "--no-color", "--unified=3"];
  if (filePath) args.push("--", filePath);
  else args.push("HEAD");
  let diff: string;
  try {
    diff = await git(cwd, args, 6000);
  } catch {
    diff = await git(cwd, ["diff", "--no-color"]).catch(() => "");
  }
  if (filePath) {
    // Also show untracked file contents as additions (like Codex does)
    try {
      const p = filePath;
      diff +=
        (await git(cwd, ["diff", "--no-color", "--no-index", "/dev/null", p], 4000)) || "";
    } catch (e) {
      const out = (e as { stdout?: string })?.stdout;
      if (out) diff += out;
    }
  }
  if (diff.length > 400_000) diff = diff.slice(0, 400_000) + "\n… (diff truncated)";
  return { diff };
}
