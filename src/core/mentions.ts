/**
 * `@path` mentions in a message, and drag-and-drop.
 *
 * Terminals deliver a dropped file as pasted text — a bare path, a quoted path,
 * or a `file://` URI. `droppedPath` recognizes those; the TUI inserts an
 * `@path` token, and `expandMentions` inlines the file's text at send time, so
 * the model reads the contents rather than a path it then has to `read`.
 *
 * Text files only, and small ones: a binary or a megabyte log belongs to the
 * `read` tool, which can slice it. The one exception is media (`image`, `video`,
 * `audio`, `pdf` by extension): those are attached as media parts, gated on the
 * active model's capabilities exactly like `read` — an audio file on an
 * image-only model is a failure the user is told about, not a silent drop.
 */
import { readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { sniffBinary } from "./fs.ts";
import {
  MAX_ATTACH_BYTES,
  mediaTypeOf,
  modelAcceptsMediaKind,
} from "./media.ts";
import type { MediaPart } from "../providers/types.ts";

const MAX_FILE_BYTES = 64_000;
const MAX_TOTAL_BYTES = 200_000;

/** A dropped/pasted token as a real file path, or null. */
export function droppedPath(
  tok: string,
  cwd: string,
  opts?: { confine?: boolean },
): string | null {
  let t = tok.trim();
  if (!t || /\n/.test(t)) return null;
  if (
    (t.startsWith("'") && t.endsWith("'")) ||
    (t.startsWith('"') && t.endsWith('"'))
  )
    t = t.slice(1, -1);
  if (t.startsWith("file://")) {
    try {
      // fileURLToPath, not `.pathname`: on win32 the latter is `/C:/Users/…`,
      // which then fails to stat, so a dropped file silently never resolved.
      t = fileURLToPath(t);
    } catch {
      return null;
    }
  }
  if (!opts?.confine && (t.startsWith("~/") || t === "~")) t = homedir() + t.slice(1);
  const p = resolve(cwd, t);
  // Confined callers (the web gateway) may only inline files inside `cwd`:
  // `@/etc/passwd` or `@../../secret` must not leak a file into the model.
  if (opts?.confine) {
    const root = resolve(cwd);
    if (p !== root && !p.startsWith(root + sep)) return null;
  }
  try {
    return statSync(p).isFile() ? p : null;
  } catch {
    return null;
  }
}

export interface MentionResult {
  /** the message text with text mentions inlined; media tokens stay as typed */
  text: string;
  /** text files whose contents were inlined */
  files: string[];
  /** media files to attach to the user message */
  media: MediaPart[];
  /**
   * Set when a media mention cannot be attached — the model does not accept
   * that kind of input, or the file is over the attach cap. The caller must
   * refuse the send and show this (the wording matches the `read` tool's).
   */
  error?: string;
}

/**
 * Replace every `@path` that names a real text file with a fenced block of its
 * contents. Unknown or oversized tokens stay literal — a tweet handle is not a
 * file mention. Media files become attachments, gated on `model`; a media file
 * the model cannot take sets `error` instead of being silently dropped.
 */
export function expandMentions(
  text: string,
  cwd: string,
  model?: string,
  opts?: { confine?: boolean },
): MentionResult {
  const files: string[] = [];
  const media: MediaPart[] = [];
  let total = 0;
  let error: string | undefined;
  // A quoted token (`@"my file.png"`) is the only way a path containing a space
  // can be mentioned: the old `@(\S+)` split at the first space, so the token
  // never resolved and the mention stayed inert with no explanation.
  const out = text.replace(
    /@(?:"([^"]+)"|'([^']+)'|(\S+))/g,
    (m, dq?: string, sq?: string, bare?: string) => {
      const tok = dq ?? sq ?? bare ?? "";
      const p = droppedPath(tok, cwd, opts);
      if (!p) return m;
      const mt = mediaTypeOf(p);
      if (mt) {
        if (error) return m;
        const [kind, mimeType] = mt;
        if (!modelAcceptsMediaKind(kind, model)) {
          error = `error: ${p} is ${kind} (${mimeType}) and the current model (${model ?? "unknown"}) does not accept ${kind} input`;
          return m;
        }
        let buf: Buffer;
        try {
          const st = statSync(p);
          if (st.size > MAX_ATTACH_BYTES) {
            error = `error: ${p} is ${kind} (${mimeType}, ${(st.size / 1e6).toFixed(1)}MB) — too large to attach (cap ${MAX_ATTACH_BYTES / 1e6}MB)`;
            return m;
          }
          buf = readFileSync(p);
        } catch (e) {
          error = `error: cannot read ${p}: ${(e as Error).message}`;
          return m;
        }
        media.push({
          mimeType,
          data: buf.toString("base64"),
          filename: basename(p),
        });
        return m;
      }
      if (total >= MAX_TOTAL_BYTES) return m;
      let buf: Buffer;
      try {
        buf = readFileSync(p);
      } catch {
        return m;
      }
      if (buf.length > MAX_FILE_BYTES || sniffBinary(buf)) return m;
      total += buf.length;
      files.push(p);
      return `\n\n--- ${p} ---\n\`\`\`\n${buf.toString("utf8")}\n\`\`\`\n`;
    },
  );
  return { text: out, files, media, error };
}
