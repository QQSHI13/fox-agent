// models.dev catalog: cache parsing, merged lookup (a sparse reseller record
// must not beat the source provider's), and the login presets.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fox-mdev-"));
  process.env.FOX_AGENT_MODELS_CACHE = join(dir, "models.dev.json");
  process.env.FOX_AGENT_MODELS_OFFLINE = "1";
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  delete process.env.FOX_AGENT_MODELS_CACHE;
  delete process.env.FOX_AGENT_MODELS_OFFLINE;
});

const cache = (providers: unknown) =>
  writeFileSync(
    join(dir, "models.dev.json"),
    JSON.stringify({ at: Date.now(), providers }),
  );

describe("models.dev catalog", () => {
  test("no cache means static presets", async () => {
    const { providerPresets, loadCatalog } =
      await import("../src/providers/modelsdev.ts");
    expect(loadCatalog()).toBeNull();
    const ids = providerPresets().map((p) => p.id);
    expect(ids[0]).toBe("openai");
    expect(ids).toContain("openai-responses");
    expect(ids).toContain("anthropic");
  });

  test("lookupModel merges every provider's record for the same model", async () => {
    cache([
      {
        id: "aaa-reseller",
        name: "A",
        api: "http://a/v1",
        env: [],
        format: "openai-compatible",
        models: [
          {
            id: "foo-1",
            name: "foo",
            context: 100_000,
            output: 8_000,
            inputs: ["image"],
          },
        ],
      },
      {
        id: "zzz-source",
        name: "Z",
        api: "http://z/v1",
        env: [],
        format: "openai-compatible",
        models: [
          {
            id: "foo-1",
            name: "foo",
            context: 200_000,
            output: 16_000,
            reasoning: true,
            inputs: ["image", "audio"],
          },
        ],
      },
    ]);
    const { lookupModel } = await import("../src/providers/models.ts");
    // F2 made the catalog parse async (off the startup path) — wait for it to
    // land before the synchronous lookup, else the memo is still empty.
    const { loadCatalog } = await import("../src/providers/modelsdev.ts");
    // poll for the async parse: a fixed 20ms sleep lost the race under load
    for (let i = 0; i < 200 && loadCatalog() === null; i++) await Bun.sleep(10);
    const info = lookupModel("foo-1");
    expect(info.contextWindow).toBe(200_000);
    expect(info.maxOutput).toBe(16_000);
    expect(info.vision).toBe(true);
    expect(info.audio).toBe(true);
    expect(info.reasoning).toBe(true);
  });

  test("unknown models fall back to conservative UNKNOWN (no hardcoded table)", async () => {
    const { lookupModel } = await import("../src/providers/models.ts");
    // The static TABLE is gone deliberately: the catalog is the single source.
    // Without a cache and without config, every unknown id gets the same
    // conservative defaults so budget checks stay safe.
    expect(lookupModel("gpt-4o").contextWindow).toBe(131_072);
    expect(lookupModel("never-heard-of-this").contextWindow).toBe(131_072);
  });

  test("refreshCatalog honors the offline switch", async () => {
    const { refreshCatalog } = await import("../src/providers/modelsdev.ts");
    expect(await refreshCatalog()).toBe(false);
  });

  // Regression: /login in commands.test.ts calls ensureFreshCatalog(), which
  // starts a REAL refresh when the cache is missing. That fetch outlived the
  // test: it landed while cost.test.ts was running and wrote the real
  // models.dev catalog over cost.test.ts's fixture file, so
  // rateFor("priced-1") returned null and CI flaked (PR 91, PR 93, PR 94). A
  // refresh must write only to the path it started for, and drop the result if
  // the home moved on while it was in flight.
  test("a refresh that lands after the cache path moved does not overwrite the new home", async () => {
    const { mkdtempSync } = await import("node:fs");
    const other = mkdtempSync(join(tmpdir(), "fox-mdev-other-"));
    const realFetch = globalThis.fetch;
    let land: (() => void) | null = null;
    globalThis.fetch = (() =>
      new Promise<Response>((resolve) => {
        land = () =>
          resolve(
            new Response(
              JSON.stringify({
                realprov: { name: "R", env: [], models: {} },
              }),
              { status: 200 },
            ),
          );
      })) as unknown as typeof fetch;
    try {
      delete process.env.FOX_AGENT_MODELS_OFFLINE;
      cache([
        {
          id: "testprov",
          name: "T",
          env: [],
          format: "openai-compatible",
          models: [{ id: "priced-1", name: "P", cost: { input: 1, output: 2 } }],
        },
      ]);
      const { loadCatalog, refreshCatalog } =
        await import("../src/providers/modelsdev.ts");
      for (let i = 0; i < 200 && loadCatalog() === null; i++) await Bun.sleep(10);

      const refresh = refreshCatalog(); // pins this home's path
      await Bun.sleep(10);
      // the next test points the catalog somewhere else
      process.env.FOX_AGENT_MODELS_CACHE = join(other, "models.dev.json");
      land!();
      expect(await refresh).toBe(false); // dropped, not written into `other`
      expect(existsSync(join(other, "models.dev.json"))).toBe(false);
      // and the home it was started for still has its own fixture
      process.env.FOX_AGENT_MODELS_CACHE = join(dir, "models.dev.json");
      expect(loadCatalog()?.providers[0].id).toBe("testprov");
    } finally {
      globalThis.fetch = realFetch;
      rmSync(other, { recursive: true, force: true });
    }
  });
});

describe("openai-responses provider", () => {
  test("is a built-in name with a lazy resolution branch", async () => {
    const { availableProviders } = await import("../src/providers/index.ts");
    expect(availableProviders()).toContain("openai-responses");
  });
});
