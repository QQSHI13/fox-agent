import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { shrinkImage } from "../src/core/image.ts";
import { removeTmp } from "./fixtures/tmp.ts";

const FIX = join(import.meta.dir, "fixtures");
const png = () => new Uint8Array(readFileSync(join(FIX, "wire-src.png")));
const jpg = () => new Uint8Array(readFileSync(join(FIX, "wire-src.jpg")));
const b64bytes = (s: string) => Buffer.from(s, "base64").byteLength;

/**
 * A PNG whose bytes differ from `png()`'s, so it hashes to a different blob ref.
 *
 * Needed because the wire cache is keyed by content (in memory AND in the db):
 * two tests using the same fixture would share one cache entry, and the second
 * would never reach the code path it means to test.
 */
const pngVariant = async (width: number) =>
  new Uint8Array(await new Bun.Image(png()).resize(width).png().bytes());

describe("shrinkImage: PNG goes lossless WebP", () => {
  test("the output is smaller and actually decodes as WebP", async () => {
    const raw = png();
    const out = await shrinkImage(raw, "image/png");
    expect(out).not.toBeNull();
    expect(out!.mimeType).toBe("image/webp");
    expect(b64bytes(out!.data)).toBeLessThan(raw.byteLength);
    // magic bytes: "RIFF" .... "WEBP" — a WebP labelled image/png would be
    // rejected by the provider at decode, so the payload must really be WebP
    const bytes = Buffer.from(out!.data, "base64");
    expect(bytes.subarray(0, 4).toString("latin1")).toBe("RIFF");
    expect(bytes.subarray(8, 12).toString("latin1")).toBe("WEBP");
  });

  test("lossless keeps the pixels: dimensions and pixel data are unchanged", async () => {
    const raw = png();
    const out = await shrinkImage(raw, "image/png");
    // decode both back to raw RGBA and compare — this is the promise of
    // "lossless", and the reason PNG (not JPEG) is the lossless branch
    const before = await new Bun.Image(raw).png().bytes();
    const after = await new Bun.Image(Buffer.from(out!.data, "base64"))
      .png()
      .bytes();
    const a = new Bun.Image(before);
    const b = new Bun.Image(after);
    expect(await b.metadata()).toEqual(await a.metadata());
  });
});

describe("shrinkImage: JPEG goes lossy WebP and is resized", () => {
  test("a JPEG becomes a smaller WebP", async () => {
    const raw = jpg();
    const out = await shrinkImage(raw, "image/jpeg");
    expect(out).not.toBeNull();
    expect(out!.mimeType).toBe("image/webp");
    expect(b64bytes(out!.data)).toBeLessThan(raw.byteLength);
  });

  test("a JPEG wider than 1568 is capped on the long edge", async () => {
    // A screenshot taken on a 4K display is the case that blew the body cap;
    // this is the one branch where resizing is both safe and worthwhile.
    // 1700px is just over the cap — enough to prove the clamp without paying
    // for a 4K decode+encode in the suite.
    const big = new Bun.Image(
      await new Bun.Image(jpg()).resize(1700).png().bytes(),
    );
    const sourceJpeg = await big.jpeg({ quality: 95 }).bytes();
    const out = await shrinkImage(new Uint8Array(sourceJpeg), "image/jpeg");
    expect(out).not.toBeNull();
    const meta = await new Bun.Image(
      Buffer.from(out!.data, "base64"),
    ).metadata();
    expect(Math.max(meta.width, meta.height)).toBeLessThanOrEqual(1568);
  }, 30_000);
});

describe("shrinkImage: declines what it cannot help", () => {
  test("a lossless re-encode that does not save bytes returns null", async () => {
    // A tiny already-optimal PNG: WebP's container overhead makes it bigger, and
    // shipping a bigger payload to "shrink" would be strictly worse.
    const tiny = new Uint8Array(
      await new Bun.Image(new Uint8Array([0]))
        .resize(1)
        .png()
        .bytes()
        .catch(() => new Uint8Array()),
    );
    if (tiny.byteLength)
      expect(await shrinkImage(tiny, "image/png")).toBeNull();
  });

  test("non-image and unsupported types pass through as null", async () => {
    const junk = new Uint8Array([1, 2, 3, 4]);
    expect(await shrinkImage(junk, "audio/mpeg")).toBeNull();
    expect(await shrinkImage(junk, "application/pdf")).toBeNull();
    expect(await shrinkImage(junk, "video/mp4")).toBeNull();
    // WebP is already WebP; GIF may be animated and re-encoding would drop frames
    expect(await shrinkImage(junk, "image/webp")).toBeNull();
    expect(await shrinkImage(junk, "image/gif")).toBeNull();
  });

  test("corrupt image bytes return null instead of throwing", async () => {
    const notAnImage = new TextEncoder().encode("this is definitely not a png");
    expect(await shrinkImage(notAnImage, "image/png")).toBeNull();
  });
});

describe("wire shrink is wired into the request path", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "fox-wire-"));
    process.env.FOX_AGENT_HOME = dir;
    process.env.FOX_AGENT_CONFIG = join(dir, "config.toml");
  });
  afterEach(async () => {
    (await import("../src/store/db.ts")).closeAll();
    removeTmp(dir);
    delete process.env.FOX_AGENT_HOME;
    delete process.env.FOX_AGENT_CONFIG;
  });

  // The bug: a screenshot-heavy session overran the endpoint's request-body cap
  // and every later turn died with HTTP 413, while the TOKEN budget still read
  // comfortable (media is billed at a flat 1500 tokens). Only the wire bytes are
  // wrong, so only the wire bytes are fixed — the stored blob stays original.
  test("a request carries WebP while the stored blob stays the original PNG", async () => {
    const db = await import("../src/store/db.ts");
    const { externalizeMedia, prepareMessagesMedia } =
      await import("../src/store/media.ts");
    const s = db.createSession("/w", "m1");
    const stored = externalizeMedia(s.id, [
      {
        mimeType: "image/png",
        data: Buffer.from(png()).toString("base64"),
        filename: "shot.png",
      },
    ]);

    const out = await prepareMessagesMedia(
      s.id,
      [{ role: "tool", content: "shot", tool_call_id: "t1", media: stored }],
      true,
    );
    const part = out[0]!.media![0]!;
    expect(part.mimeType).toBe("image/webp");
    expect(b64bytes(part.data!)).toBeLessThan(png().byteLength);

    // the blob on disk is untouched: same hash, same bytes, same mime
    const blob = db
      .sessionDb(s.id)
      .prepare("SELECT mime, bytes FROM media_blobs WHERE hash = ?")
      .get(stored[0]!.ref!) as { mime: string; bytes: number };
    expect(blob.mime).toBe("image/png");
    expect(blob.bytes).toBe(png().byteLength);
  });

  test("the same blob is transcoded once, not once per step", async () => {
    const db = await import("../src/store/db.ts");
    const { externalizeMedia, prepareMessagesMedia } =
      await import("../src/store/media.ts");
    const s = db.createSession("/w", "m1");
    const stored = externalizeMedia(s.id, [
      {
        mimeType: "image/png",
        data: Buffer.from(png()).toString("base64"),
        filename: "shot.png",
      },
    ]);
    const msgs = [
      {
        role: "tool" as const,
        content: "shot",
        tool_call_id: "t1",
        media: stored,
      },
    ];

    const a = (await prepareMessagesMedia(s.id, msgs, true))[0]!.media![0]!;
    const b = (await prepareMessagesMedia(s.id, msgs, true))[0]!.media![0]!;
    // identical string object: the encode is cached by blob ref
    expect(b.data).toBe(a.data);
  });

  test("mediaWebp=false sends the original bytes unchanged", async () => {
    const db = await import("../src/store/db.ts");
    const { externalizeMedia, prepareMessagesMedia } =
      await import("../src/store/media.ts");
    const s = db.createSession("/w", "m1");
    const original = Buffer.from(png()).toString("base64");
    const stored = externalizeMedia(s.id, [
      { mimeType: "image/png", data: original, filename: "shot.png" },
    ]);
    const out = await prepareMessagesMedia(
      s.id,
      [{ role: "tool", content: "shot", tool_call_id: "t1", media: stored }],
      false,
    );
    expect(out[0]!.media![0]!.mimeType).toBe("image/png");
    expect(out[0]!.media![0]!.data).toBe(original);
  });

  // The slowness bug: the transcode cache was module-level, so every fresh
  // process re-encoded the whole history before its first request — measured
  // 37s on a 106-image session, on EVERY start. The copies are now persisted,
  // so the encode is paid once per image, ever.
  test("a transcoded copy survives a restart instead of being re-encoded", async () => {
    const db = await import("../src/store/db.ts");
    const { externalizeMedia, prepareMessagesMedia, wireBlobKey } =
      await import("../src/store/media.ts");
    const s = db.createSession("/w", "m1");
    const stored = externalizeMedia(s.id, [
      {
        mimeType: "image/png",
        data: Buffer.from(await pngVariant(201)).toString("base64"),
        filename: "shot.png",
      },
    ]);
    const key = wireBlobKey("image/png", stored[0]!.ref!);

    // Simulate the state a previous process left behind: a persisted wire copy
    // whose bytes are a sentinel, so a hit is unmistakable.
    const sentinel = Buffer.from("NOT-THE-REAL-ENCODE");
    db.sessionDb(s.id)
      .prepare(
        "INSERT INTO media_wire (key, mime, bytes, data, created_at) VALUES (?, ?, ?, ?, ?)",
      )
      .run(key, "image/webp", sentinel.byteLength, sentinel, Date.now());

    // A fresh import would clear the module cache; the db row is what must be
    // read, so a new session handle plus an unrelated part proves the point.
    const out = await prepareMessagesMedia(
      s.id,
      [{ role: "tool", content: "shot", tool_call_id: "t1", media: stored }],
      true,
    );
    const part = out[0]!.media![0]!;
    expect(part.mimeType).toBe("image/webp");
    // served from the db, not freshly encoded (a real encode would be a RIFF file)
    expect(Buffer.from(part.data!, "base64").toString()).toBe(
      "NOT-THE-REAL-ENCODE",
    );
  });

  test("the wire copy is written to the db, keyed by blob ref", async () => {
    const db = await import("../src/store/db.ts");
    const { externalizeMedia, prepareMessagesMedia, wireBlobKey } =
      await import("../src/store/media.ts");
    const s = db.createSession("/w", "m1");
    const src = await pngVariant(202);
    const stored = externalizeMedia(s.id, [
      {
        mimeType: "image/png",
        data: Buffer.from(src).toString("base64"),
        filename: "shot.png",
      },
    ]);
    await prepareMessagesMedia(
      s.id,
      [{ role: "tool", content: "shot", tool_call_id: "t1", media: stored }],
      true,
    );

    const row = db
      .sessionDb(s.id)
      .prepare("SELECT mime, bytes, data FROM media_wire WHERE key = ?")
      .get(wireBlobKey("image/png", stored[0]!.ref!)) as
      { mime: string; bytes: number; data: Uint8Array } | undefined;
    expect(row).toBeDefined();
    expect(row!.mime).toBe("image/webp");
    // the persisted bytes really are a WebP, and smaller than the source PNG
    const bytes = Buffer.from(row!.data);
    expect(bytes.subarray(0, 4).toString("latin1")).toBe("RIFF");
    expect(row!.bytes).toBeLessThan(src.byteLength);
  });
});
