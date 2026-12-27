import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { droppedPath, expandMentions } from "../src/core/mentions.ts";

describe("mentions", () => {
  test("bare, quoted and file:// drops resolve; junk does not", () => {
    const dir = mkdtempSync(join(tmpdir(), "fox-mentions-"));
    writeFileSync(join(dir, "a.ts"), "const a = 1;\n");
    try {
      expect(droppedPath("a.ts", dir)).toBe(join(dir, "a.ts"));
      expect(droppedPath(`'${join(dir, "a.ts")}'`, dir)).toBe(
        join(dir, "a.ts"),
      );
      expect(droppedPath(`file://${join(dir, "a.ts")}`, dir)).toBe(
        join(dir, "a.ts"),
      );
      expect(droppedPath("nope.ts", dir)).toBeNull();
      expect(droppedPath("@handle", dir)).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("@path inlines the file; unknown tokens stay literal", () => {
    const dir = mkdtempSync(join(tmpdir(), "fox-mentions-"));
    writeFileSync(join(dir, "b.txt"), "hello file\n");
    try {
      const { text, files } = expandMentions(
        "look at @b.txt and @notreal please",
        dir,
      );
      expect(files).toEqual([join(dir, "b.txt")]);
      expect(text).toContain("hello file");
      expect(text).toContain("@notreal");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("binaries are not inlined", () => {
    const dir = mkdtempSync(join(tmpdir(), "fox-mentions-"));
    writeFileSync(join(dir, "bin.dat"), Buffer.from([0, 1, 2]));
    try {
      const { text, files } = expandMentions("@bin.dat", dir);
      expect(files).toEqual([]);
      expect(text).toBe("@bin.dat");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("@path of a media file attaches it, gated on the model's capabilities", async () => {
    const dir = mkdtempSync(join(tmpdir(), "fox-mentions-"));
    const png = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
    ]);
    writeFileSync(join(dir, "shot.png"), png);
    writeFileSync(join(dir, "clip.mp3"), Buffer.from([0xff, 0xfb, 0x90, 0]));
    const { setConfiguredModels } = await import(
      "../src/providers/models.ts"
    );
    setConfiguredModels([
      { id: "vision-model", input: ["image"] },
      { id: "audio-model", input: ["audio"] },
    ]);
    try {
      // an image mention on a vision model attaches bytes; the token stays in
      // the text so the model still sees the path
      const ok = expandMentions("@shot.png describe it", dir, "vision-model");
      expect(ok.error).toBeUndefined();
      expect(ok.files).toEqual([]);
      expect(ok.media.length).toBe(1);
      expect(ok.media[0]!.mimeType).toBe("image/png");
      expect(ok.media[0]!.filename).toBe("shot.png");
      expect(ok.media[0]!.data).toBe(png.toString("base64"));
      expect(ok.text).toContain("@shot.png");

      // the same image on a model that takes no images fails the same way
      // `read` does rather than silently dropping the attachment
      const no = expandMentions("@shot.png look", dir, "audio-model");
      expect(no.error).toContain("does not accept image input");
      expect(no.media).toEqual([]);

      // and audio on an image-only model fails too
      const wrong = expandMentions("@clip.mp3 listen", dir, "vision-model");
      expect(wrong.error).toContain("does not accept audio input");

      // unknown model: fail safe
      const unknown = expandMentions("@shot.png hi", dir, "no-such-model");
      expect(unknown.error).toContain("does not accept image input");
    } finally {
      setConfiguredModels([]);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // Regression: `@(\S+)` split a quoted mention at the first space, so a path
  // containing one never resolved and the mention stayed silently inert.
  test("a quoted @path with spaces resolves", () => {
    const dir = mkdtempSync(join(tmpdir(), "fox-mentions-"));
    writeFileSync(join(dir, "my file.txt"), "hello spaced\n");
    try {
      const r = expandMentions('look at @"my file.txt" please', dir);
      expect(r.files).toEqual([join(dir, "my file.txt")]);
      expect(r.text).toContain("hello spaced");
      const q = expandMentions("read @'my file.txt' now", dir);
      expect(q.files).toEqual([join(dir, "my file.txt")]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
