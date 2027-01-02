import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeTmp } from "./fixtures/tmp.ts";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fox-endpoint-models-"));
  process.env.FOX_AGENT_HOME = dir;
  // BOTH: loadConfig reads the global config from FOX_AGENT_CONFIG when set,
  // else ~/.config — setting only the home left this suite asserting against
  // the developer's real config (a stray key there flips expect(warnings)).
  // Point it inside the tmp home; never touch the real config (CLAUDE.md).
  process.env.FOX_AGENT_CONFIG = join(dir, "config.toml");
});

afterEach(() => {
  removeTmp(dir);
  delete process.env.FOX_AGENT_HOME;
  delete process.env.FOX_AGENT_CONFIG;
});

describe("endpoint /models cache", () => {
  test("fetches an openai-style listing, caches it, and re-reads from disk", async () => {
    const server = Bun.serve({
      port: 0,
      fetch: (req) => {
        if (req.headers.get("authorization") !== "Bearer k")
          return new Response("nope", { status: 401 });
        return Response.json({
          data: [{ id: "b-model", context_window: 200_000 }, { id: "a-model" }],
        });
      },
    });
    try {
      const base = `http://127.0.0.1:${server.port}/v1`;
      const { endpointModels, refreshEndpointModels } =
        await import("../src/providers/endpointmodels.ts");
      expect(endpointModels(base)).toBeNull();
      expect(await refreshEndpointModels(base, "k")).toBe(true);
      const models = endpointModels(base)!;
      expect(models.map((m) => m.id)).toEqual(["a-model", "b-model"]);
      expect(models[1].context).toBe(200_000);
      expect(models[1].inputs).toBeUndefined(); // no modality fields reported
    } finally {
      server.stop(true);
    }
  });

  test("kimi-style modality fields land in inputs — a model declaring image support reads as vision", async () => {
    const server = Bun.serve({
      port: 0,
      fetch: () =>
        Response.json({
          data: [
            {
              id: "kimi-for-coding",
              context_length: 1_048_576,
              supports_image_in: true,
              supports_video_in: true,
              modalities: { input: ["text", "image", "video"] },
            },
            {
              id: "text-only",
              context_length: 8192,
              modalities: { input: ["text"] },
            },
          ],
        }),
    });
    try {
      const base = `http://127.0.0.1:${server.port}/v1`;
      const { endpointModels, refreshEndpointModels } =
        await import("../src/providers/endpointmodels.ts");
      expect(await refreshEndpointModels(base, "k")).toBe(true);
      const [kimi, textOnly] = endpointModels(base)!;
      expect(kimi.inputs).toContain("image");
      expect(kimi.inputs).toContain("video");
      expect(textOnly.inputs).toEqual(["text"]); // text-only declared as such
    } finally {
      server.stop(true);
    }
  });

  test("google listings strip the models/ prefix; failure leaves the cache alone", async () => {
    const server = Bun.serve({
      port: 0,
      fetch: () =>
        Response.json({
          models: [{ name: "models/gemini-x", inputTokenLimit: 1_000_000 }],
        }),
    });
    try {
      const base = `http://127.0.0.1:${server.port}`;
      const { endpointModels, refreshEndpointModels } =
        await import("../src/providers/endpointmodels.ts");
      expect(await refreshEndpointModels(base, "k", "google")).toBe(true);
      expect(endpointModels(base)![0].id).toBe("gemini-x");
      expect(endpointModels(base)![0].context).toBe(1_000_000);
      server.stop(true);
      expect(await refreshEndpointModels(base, "k", "google")).toBe(false);
      expect(endpointModels(base)![0].id).toBe("gemini-x"); // old cache survives a failed refresh
    } finally {
      server.stop(true);
    }
  });

  // Regression: endpoints report input modalities as MIME types
  // ("image/png") as often as plain kinds ("image"). The old
  // `inputs.includes("image")` missed every MIME-typed record, so a
  // vision-capable model read as text-only and refused image attachments.
  test("MIME-typed modality inputs resolve to vision/audio/pdf", async () => {
    const server = Bun.serve({
      port: 0,
      fetch: () =>
        Response.json({
          data: [
            {
              id: "mime-vision",
              context_window: 200_000,
              modalities: { input: ["text", "image/png", "image/jpeg"] },
            },
            {
              id: "mime-audio",
              context_window: 200_000,
              modalities: { input: ["text", "audio/mpeg"] },
            },
            {
              id: "plain-vision",
              context_window: 200_000,
              modalities: { input: ["text", "image"] },
            },
          ],
        }),
    });
    try {
      const base = `http://127.0.0.1:${server.port}/v1`;
      const { refreshEndpointModels } =
        await import("../src/providers/endpointmodels.ts");
      expect(await refreshEndpointModels(base, "k")).toBe(true);
      const { lookupModel, setActiveEndpoint } =
        await import("../src/providers/models.ts");
      setActiveEndpoint(base);
      try {
        expect(lookupModel("mime-vision").vision).toBe(true);
        expect(lookupModel("mime-audio").audio).toBe(true);
        expect(lookupModel("mime-audio").vision).toBe(false);
        expect(lookupModel("plain-vision").vision).toBe(true);
        // case-insensitive: an endpoint lists `MiniMax-M3`, a config row may
        // say `minimax-m3` — an exact match silently fell back to the default
        expect(lookupModel("MIME-VISION").contextWindow).toBe(200_000);
      } finally {
        setActiveEndpoint(null);
      }
    } finally {
      server.stop(true);
    }
  });
});
