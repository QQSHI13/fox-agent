import {
  chmodSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  lstatSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { ToolDef } from "../providers/types.ts";
import type { ToolContext, ToolResult } from "../core/tool.ts";
import { fail, ok } from "../core/tool.ts";
import { sniffBinary } from "../core/fs.ts";
import { mediaTypeOf, modelAcceptsMediaKind } from "../core/media.ts";
import { applyEdits, syntaxWarning, type EditOp } from "./patch.ts";
import { diagnose } from "../lsp/client.ts";

const execFileP = promisify(execFile);
export const MAX_READ_BYTES = 10_000_000;

/** Temp-file + rename so a crash or ENOSPC never truncates the original. */
let atomicSeq = 0;
function writeFileAtomic(path: string, content: string): void {
  const tmp = `${path}.fox-tmp-${process.pid}-${++atomicSeq}`;
  try {
    writeFileSync(tmp, content);
    try {
      const st = statSync(path);
      if (st.isFile()) chmodSync(tmp, st.mode & 0o7777);
    } catch {
      // new file: leave the default mode
    }
    renameSync(tmp, path);
  } catch (e) {
    try {
      rmSync(tmp, { force: true });
    } catch {}
    throw e;
  }
}

/**
 * What to append to an edit/write result about the state of the file afterwards.
 *

 * A language server is authoritative when one answers: it type-checks, so it
 * catches the errors that matter, and its output supersedes the transpiler's
 * parse check. `syntaxWarning` stays as the fallback for when no server is
 * configured, not installed, or silent — without it, a `.py` edit on a machine
 * with no pyright would lose the one check fox-agent used to do.
 */
async function afterWrite(
  path: string,
  absPath: string,
  content: string,
  ctx: ToolContext,
): Promise<string> {
  if (ctx.diagnostics !== false) {
    const diags = await diagnose(absPath, content, {
      servers: ctx.lsp,
      cwd: ctx.cwd,
    });
    if (diags) return `\n${diags}`;
  }
  const warn = syntaxWarning(path, content);
  return warn ? `\n${warn}` : "";
}

/**
 * Does the active model accept this kind of media input? Fails safe (false)
 * with no provider config: an attachment a text-only model cannot parse would
 * be dropped silently or fail the whole request. Shared by `read` and `fetch`;
 * the table and the capability check live in core/media.ts so `@path` mentions
 * gate on the same answer.
 */
export function modelAcceptsMedia(
  kind: import("../core/media.ts").MediaKind,
  ctx: ToolContext,
): boolean {
  return modelAcceptsMediaKind(kind, ctx.providerCfg?.model);
}

// ---------- read ----------

export const readDef: ToolDef = {
  name: "read",
  description:
    "Read a file's contents. Text returns line-numbered (n: line) output. An explicit limit is honoured exactly — even above the configured read/output caps — so a large file read in pages with offset/limit is never silently cut. Set full=true to read the entire file regardless of size. Image/audio/video/pdf attach as media when the model accepts that kind (otherwise an error says so); other binary files are refused.",
  parameters: {
    type: "object",
    properties: {
      path: { type: "string", description: "File path" },
      offset: { type: "number", description: "1-based start line" },
      limit: {
        type: "number",
        description:
          "Max lines to return; honoured exactly — a window the caller sized is never re-capped",
      },
      full: {
        type: "boolean",
        description:
          "Read the entire file regardless of size, bypassing every cap and guard",
      },
    },
    required: ["path"],
  },
};

export async function readRun(
  args: { path: string; offset?: number; limit?: number; full?: boolean },
  ctx: ToolContext,
): Promise<ToolResult> {
  const p = resolve(ctx.cwd, args.path);
  const full = args.full === true;
  let buf: Buffer;
  try {
    const st = statSync(p);
    if (st.isDirectory()) return fail(`error: ${args.path} is a directory`);
    // A FIFO or character device reports size 0 and has no EOF: readFileSync
    // would block the event loop forever (or read without bound for /dev/zero).
    if (!st.isFile())
      return fail(`error: ${args.path} is not a regular file`);
    // full=true bypasses the byte cap: the caller explicitly asked for everything
    if (!full && st.size > MAX_READ_BYTES)
      return fail(
        `error: ${args.path} is ${(st.size / 1e6).toFixed(1)}MB — too large for read; use exec to slice it`,
      );
    buf = readFileSync(p);
  } catch (e) {
    return fail(`error: cannot read ${args.path}: ${(e as Error).message}`);
  }
  const media = mediaTypeOf(p);
  if (media) {
    const [kind, mimeType] = media;
    const info = ctx.providerCfg?.model;
    if (!modelAcceptsMedia(kind, ctx)) {
      return fail(
        `error: ${args.path} is ${kind} (${mimeType}, ${buf.length} bytes) and the current model (${info ?? "unknown"}) does not accept ${kind} input`,
      );
    }
    return {
      ok: true,
      output: `${args.path}: ${mimeType}, ${(buf.length / 1024).toFixed(1)} KB — attached as ${kind} content below`,
      media: [
        { mimeType, data: buf.toString("base64"), filename: basename(p) },
      ],
    };
  }
  if (sniffBinary(buf))
    return fail(`error: ${args.path} is binary (${buf.length} bytes)`);

  const raw = buf.toString("utf8");
  let lines = raw.split("\n");
  // A trailing newline splits into a final empty element. It is not a line:
  // counting it made "N lines total" one too high and offered a continuation
  // offset past the last real line.
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  const total = lines.length;
  const requested = args.offset ?? 1;
  const off = Math.max(
    1,
    Number.isFinite(requested) ? Math.floor(requested) : 1,
  );
  if (off > total) {
    // "offset past the end" used to return "(empty file)", which reads as a
    // zero-byte file and sends the caller looking for a bug that is not there
    return ok(
      `${args.path}: offset ${off} is past the end (${total} line${total === 1 ? "" : "s"} in the file)`,
    );
  }
  lines = lines.slice(off - 1);
  // The caller's limit is the budget — honoured exactly, never re-capped. It
  // used to be silently re-capped at 2000 lines, so `limit: 5000` returned 2000
  // and looked complete. An explicit limit means the caller sized what it can
  // afford; the soft caps in the loop below stay out of its way and only apply
  // to a read with no limit at all.
  const asked =
    args.limit && args.limit > 0 ? Math.floor(args.limit) : undefined;
  if (asked !== undefined) lines = lines.slice(0, asked);

  let out = "";
  // ONE budget for the loop and for the note, so the "truncated at line N" note
  // names the first line the reader does NOT see — no gap between the body and
  // the number. The configured `readCap`/`outCap` soft budgets guard against a
  // runaway or unbounded read. An explicit limit is caller-sized and is honoured
  // even above those soft budgets — `read({limit: 5000})` returns all 5000 lines
  // rather than an unexplained ~600. full=true bypasses every budget.
  const soft = full
    ? Infinity
    : asked !== undefined
      ? Infinity
      : Math.min(ctx.readCap ?? 50_000, ctx.toolOutputCap ?? 30_000);
  let shown = 0;
  for (let i = 0; i < lines.length; i++) {
    const l = `${off + i}: ${lines[i]}\n`;
    if (out.length + l.length > soft) break; // soft budget: say where it bit below
    out += l;
    shown++;
  }
  const stoppedEarly = shown < lines.length;
  const body = out.trimEnd() || "(empty file)";
  const lastShown = off + shown - 1;
  const more = total > lastShown || stoppedEarly;
  // name what was held back and how to get it — a bare "(N lines total)" after
  // a cut listing reads as the whole file to a model that is skimming
  const notes = [
    stoppedEarly
      ? `… truncated at line ${off + shown} of ${total} total — soft budget; re-read with full:true or a smaller limit`
      : "",
    more && !stoppedEarly
      ? `${total} lines total; showed through line ${lastShown} — continue with offset: ${lastShown + 1}`
      : "",
  ].filter(Boolean);
  const result = ok(notes.length ? `${body}\n(${notes.join("; ")})` : body);
  // tell the framework this result is caller-sized: no harness re-cap, no
  // presentation truncation. Without this the next step (and the transcript)
  // silently saw an excerpt no matter how the read was asked for.
  if (full || asked !== undefined) result.uncapped = true;
  return result;
}

// ---------- write ----------

export const writeDef: ToolDef = {
  name: "write",
  description: "Write a file (creates parent dirs; overwrites in place).",
  parameters: {
    type: "object",
    properties: {
      path: { type: "string", description: "File path" },
      content: { type: "string", description: "Full new contents of the file" },
    },
    required: ["path", "content"],
  },
};

export async function writeRun(
  args: { path: string; content: string },
  ctx: ToolContext,
): Promise<ToolResult> {
  const p = resolve(ctx.cwd, args.path);
  mkdirSync(dirname(p), { recursive: true });
  writeFileAtomic(p, args.content);
  // write used to report nothing about what it produced, so a newly created file
  // with a type error looked identical to a clean one
  return ok(
    `wrote ${args.path} (${Buffer.byteLength(args.content)} bytes)${await afterWrite(args.path, p, args.content, ctx)}`,
  );
}

// ---------- edit ----------

export const editDef: ToolDef = {
  name: "edit",
  description:
    "Edit a file. Pass edits:[{oldString,newString,replaceAll?}] (multiple changes applied in order) or a single oldString/newString. Exact-match first; falls back to whitespace-tolerant match preserving relative indentation.",
  parameters: {
    type: "object",
    properties: {
      path: { type: "string", description: "File path" },
      edits: {
        type: "array",
        items: {
          type: "object",
          properties: {
            oldString: { type: "string", description: "Exact text to find" },
            newString: { type: "string", description: "Replacement text" },
            replaceAll: {
              type: "boolean",
              description: "Replace every occurrence instead of the first",
            },
          },
          required: ["oldString", "newString"],
        },
        description: "Batch of replacements applied in order",
      },
      oldString: { type: "string", description: "Text to find" },
      newString: { type: "string", description: "Replacement text" },
      replaceAll: { type: "boolean", description: "Replace every occurrence" },
    },
    required: ["path"],
  },
};

export async function editRun(
  args: {
    path: string;
    edits?: EditOp[];
    oldString?: string;
    newString?: string;
    replaceAll?: boolean;
  },
  ctx: ToolContext,
): Promise<ToolResult> {
  const p = resolve(ctx.cwd, args.path);

  const ops: EditOp[] =
    args.edits && args.edits.length
      ? args.edits
      : args.oldString !== undefined && args.newString !== undefined
        ? [
            {
              oldString: args.oldString,
              newString: args.newString,
              replaceAll: args.replaceAll,
            },
          ]
        : [];
  if (!ops.length) return fail("error: provide edits[] or oldString+newString");

  let raw: string;
  try {
    const buf = readFileSync(p);
    // Reading as UTF-8 and writing the string back replaces every byte it could
    // not decode with U+FFFD — one edit destroyed a Latin-1/UTF-16 file. Refuse
    // files that do not round-trip losslessly instead of corrupting them.
    raw = buf.toString("utf8");
    if (!Buffer.from(raw, "utf8").equals(buf))
      return fail(
        `error: ${args.path} is not UTF-8 text — refusing to edit (a write would corrupt it)`,
      );
    if (sniffBinary(buf))
      return fail(`error: ${args.path} is binary (${buf.length} bytes)`);
  } catch (e) {
    return fail(`error: ${(e as Error).message}`);
  }

  try {
    const { content, applied, fuzzy } = applyEdits(raw, ops);
    // Atomic replace: a crash or ENOSPC mid-write must not truncate the original.
    writeFileAtomic(p, content);
    return ok(
      `edited ${args.path} (${applied} replacement${applied === 1 ? "" : "s"}${fuzzy ? `, ${fuzzy} via whitespace-tolerant match` : ""})${await afterWrite(args.path, p, content, ctx)}`,
    );
  } catch (e) {
    return fail(
      (e as Error).message.startsWith("edit:")
        ? (e as Error).message
        : `error: edit failed: ${(e as Error).message}`,
    );
  }
}

// ---------- glob ----------

export const globDef: ToolDef = {
  name: "glob",
  description:
    "Find files by wildcard pattern (e.g. src/**/*.ts). Pass limit to cap the number of results (default from config searchLimit, 500). Dotfiles are included only when config searchHidden is on.",
  parameters: {
    type: "object",
    properties: {
      pattern: {
        type: "string",
        description: "Wildcard pattern, e.g. src/**/*.ts",
      },
      path: { type: "string", description: "Base dir (default cwd)" },
      limit: {
        type: "number",
        description:
          "Max results to return; defaults to config searchLimit (500)",
      },
    },
    required: ["pattern"],
  },
};

/**
 * Fallback result cap for glob/grep when the context carries none.
 *
 * The live default is config `searchLimit` (threaded through ToolContext); this
 * constant only applies to a bare ToolContext (tests, the SDK). A caller-chosen
 * `limit` always wins, and hitting the cap is announced in the result — an
 * unannounced cut reads as "that is all of them", which is how a model
 * concludes a symbol has no other callers.
 */
const SEARCH_LIMIT_DEFAULT = 500;

export async function globRun(
  args: { pattern: string; path?: string; limit?: number },
  ctx: ToolContext,
): Promise<ToolResult> {
  const base = resolve(ctx.cwd, args.path ?? ".");
  const g = new Bun.Glob(args.pattern);
  const limit = Math.max(
    1,
    Math.floor(args.limit ?? ctx.searchLimit ?? SEARCH_LIMIT_DEFAULT),
  );
  const found: string[] = [];
  let truncated = false;
  for await (const f of g.scan({ cwd: base, dot: ctx.searchHidden === true })) {
    if (found.length >= limit) {
      truncated = true;
      break;
    }
    found.push(f.split("\\").join("/"));
  }
  found.sort();
  if (!found.length) return ok("(no matches)");
  return ok(
    truncated
      ? `${found.join("\n")}\n… (truncated at ${limit} results — narrow the pattern or raise limit)`
      : found.join("\n"),
  );
}

// ---------- grep ----------

export const grepDef: ToolDef = {
  name: "grep",
  description:
    "Search file contents with a regex. Output 'path:line: match'. Uses ripgrep when available. Pass limit to cap matches; defaults to config searchLimit (500). Dotfiles are searched only when config searchHidden is on.",
  parameters: {
    type: "object",
    properties: {
      pattern: { type: "string", description: "Regex to match" },
      path: { type: "string", description: "Dir or file (default cwd)" },
      include: { type: "string", description: "Glob filter e.g. '*.ts'" },
      limit: {
        type: "number",
        description:
          "Max matches to return; defaults to config searchLimit (500)",
      },
    },
    required: ["pattern"],
  },
};

export async function grepRun(
  args: { pattern: string; path?: string; include?: string; limit?: number },
  ctx: ToolContext,
): Promise<ToolResult> {
  const p = resolve(ctx.cwd, args.path ?? ".");
  let re: RegExp;
  try {
    re = new RegExp(args.pattern);
  } catch (e) {
    return fail(`error: bad pattern: ${(e as Error).message}`);
  }
  const limit = Math.max(
    1,
    Math.floor(args.limit ?? ctx.searchLimit ?? SEARCH_LIMIT_DEFAULT),
  );

  const rg = Bun.which("rg");
  if (rg) {
    const argv = [
      "--line-number",
      "--no-heading",
      "--color",
      "never",
      "--glob",
      "!.git",
    ];
    // dotfiles are searched only when config searchHidden is on; `.git` stays out
    if (ctx.searchHidden === true) argv.push("--hidden");
    // node_modules is never interesting, with or without an include glob
    argv.push("--glob", "!node_modules");
    if (args.include) argv.push("--glob", args.include);
    // `--` so a pattern like `--files` is searched, not parsed as a flag.
    // `-e` so a pattern starting with `-` is always a pattern.
    argv.push("-e", args.pattern, "--", p);
    try {
      const { stdout } = await execFileP(rg, argv, {
        maxBuffer: 64 * 1024 * 1024,
        timeout: 30_000,
      });
      // one pass, then slice: rg's own `--max-count` is PER FILE, so it cannot
      // bound a whole-repo search. The listing is cut at the caller's limit and
      // says so — an unannounced cut reads as "that is all of them", which is
      // how a model concludes a symbol has no other callers.
      const lines = stdout.split("\n").filter(Boolean);
      if (!lines.length) return ok("(no matches)");
      if (lines.length <= limit) return ok(lines.join("\n"));
      return ok(
        `${lines.slice(0, limit).join("\n")}\n… (truncated at ${limit} of ${lines.length}+ matches — narrow the pattern, add include, or raise limit)`,
      );
    } catch (e) {
      if ((e as { code?: number }).code === 1) return ok("(no matches)");
      // fall through to walker on other failures
    }
  }
  return ok(walkGrep(re, p, args.include, limit, ctx.searchHidden === true));
}

const SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  ".venv",
  "venv",
  "__pycache__",
  "dist",
  "build",
  ".next",
]);

/** Exported for tests: the offline fallback's include-glob semantics. */
export function walkGrep(
  re: RegExp,
  root: string,
  include: string | undefined,
  limit: number,
  hidden = false,
): string {
  const out: string[] = [];
  let truncated = false; // a further match existed past `limit` — say so, like the rg path
  const includeRe = include ? new Bun.Glob(include) : null;
  const seen = new Set<string>();
  const MAX_DEPTH = 20;

  const walk = (dir: string, depth: number) => {
    if (out.length >= limit && truncated) return; // already full AND noted: stop
    if (depth > MAX_DEPTH) return;
    // resolve the real path so a symlink loop (ln -s . loop) terminates
    let real: string;
    try {
      real = realpathSync(dir);
    } catch {
      return;
    }
    if (seen.has(real)) return;
    seen.add(real);
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of entries.sort()) {
      if (out.length >= limit && truncated) return;
      const full = join(dir, name);
      let st;
      try {
        // lstat: never follow a symlinked dir into a loop; symlinked files are
        // still read via readFileSync below (open follows the link once).
        st = lstatSync(full);
      } catch {
        continue;
      }
      if (st.isSymbolicLink()) {
        // Skip symlinked directories entirely; symlinked files are treated as
        // files only if they are small (stat follows once for the size check).
        try {
          const t = statSync(full);
          if (t.isDirectory()) continue;
          if (!t.isFile() || t.size > 2_000_000) continue;
        } catch {
          continue;
        }
      } else if (st.isDirectory()) {
        if (!SKIP_DIRS.has(name) && (hidden || !name.startsWith(".")))
          walk(full, depth + 1);
        continue;
      } else if (!st.isFile() || st.size > 2_000_000) {
        continue;
      }
      // Match the include glob against the path RELATIVE to the search root
      // (so `src/**/*.ts` works), with the basename as the fallback (so the
      // common `*.ts` does too — a glob without `**` does not match a path).
      const rel = relative(root, full).split("\\").join("/");
      if (includeRe && !includeRe.match(rel) && !includeRe.match(name))
        continue;
      try {
        const buf = readFileSync(full);
        if (sniffBinary(buf.subarray(0, 4000))) continue;
        const lines = buf.toString("utf8").split("\n");
        for (let i = 0; i < lines.length; i++) {
          if (!re.test(lines[i])) continue;
          if (out.length < limit)
            out.push(`${full}:${i + 1}: ${lines[i].trim().slice(0, 300)}`);
          else truncated = true; // a match existed past the cap: the result is incomplete
        }
      } catch {}
    }
  };

  try {
    if (statSync(root).isFile()) {
      const buf = readFileSync(root);
      if (!sniffBinary(buf.subarray(0, 4000))) {
        buf
          .toString("utf8")
          .split("\n")
          .forEach((l, i) => {
            if (!re.test(l)) return;
            if (out.length < limit)
              out.push(`${root}:${i + 1}: ${l.trim().slice(0, 300)}`);
            else truncated = true; // a match existed past the cap: incomplete
          });
      }
    } else walk(root, 0);
  } catch {}

  if (!out.length) return "(no matches)";
  return truncated
    ? `${out.slice(0, limit).join("\n")}\n… (truncated at ${limit} of ${out.length}+ matches — narrow the pattern, add include, or raise limit)`
    : out.join("\n");
}
