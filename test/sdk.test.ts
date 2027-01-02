// Exercises the session + turn machinery exported from src/sdk.ts — the surface
// a non-bundled plugin uses for fork-and-run without importing src/loop/*.
// Hermetic: FOX_AGENT_HOME/CONFIG point at a tmp dir; chat is an offline mock.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ChatFn, ChatMessage, ProviderConfig } from "../src/sdk.ts";
import { removeTmp } from "./fixtures/tmp.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fox-sdk-"));
  process.env.FOX_AGENT_HOME = dir;
  process.env.FOX_AGENT_CONFIG = join(dir, "config.toml");
});
afterEach(() => {
  removeTmp(dir);
  delete process.env.FOX_AGENT_HOME;
  delete process.env.FOX_AGENT_CONFIG;
});

// the runtime tail is pushed as a separate trailing user message; echo the
// actual user message before it
const echoChat: ChatFn = async function* (
  _cfg: ProviderConfig,
  messages: ChatMessage[],
) {
  const user = [...messages]
    .reverse()
    .find((m) => m.role === "user" && !m.content.startsWith("<runtime>"));
  yield { type: "text", delta: user?.content ?? "" };
  yield { type: "done", reason: "stop" };
};

describe("sdk: session + turn machinery exposed to plugins", () => {
  test("forkSession + runTurnOn run a turn on the fork without touching the source", async () => {
    const sdk = await import("../src/sdk.ts");
    const src = sdk.createSession("/tmp", "m1");
    const first = await sdk.runTurnOn(src.id, "hello", {
      provider: { baseUrl: "", apiKey: "", model: "m1" },
      turn: { chat: echoChat },
    });
    expect(first.text).toContain("hello");
    const before = sdk.visibleNodes(sdk.projectView(src.id)).length;

    const fork = sdk.forkSession(src.id)!;
    expect(fork.id).not.toBe(src.id);
    const second = await sdk.runTurnOn(fork.id, "side question", {
      provider: { baseUrl: "", apiKey: "", model: "m1" },
      turn: { chat: echoChat },
    });
    expect(second.text).toContain("side question");

    const forkView = sdk
      .visibleNodes(sdk.projectView(fork.id))
      .map((n) => n.content);
    expect(forkView).toContain("hello");
    expect(forkView).toContain("side question");
    // the source session is untouched by the fork's turn
    expect(sdk.visibleNodes(sdk.projectView(src.id)).length).toBe(before);
    expect(sdk.turnRunning(src.id)).toBe(false);
    expect(sdk.turnRunning(fork.id)).toBe(false);
  });

  test("runTurnOn rejects an unknown session", async () => {
    const sdk = await import("../src/sdk.ts");
    await expect(
      sdk.runTurnOn("nope", "hi", { turn: { chat: echoChat } }),
    ).rejects.toThrow("no such session");
  });

  test("applyViewOps + undoOp/redoOp are reversible through the SDK", async () => {
    const sdk = await import("../src/sdk.ts");
    const s = sdk.createSession("/tmp", "m1");
    await sdk.runTurnOn(s.id, "hello", {
      provider: { baseUrl: "", apiKey: "", model: "m1" },
      turn: { chat: echoChat },
    });
    const userNode = sdk
      .visibleNodes(sdk.projectView(s.id))
      .find((n) => n.msg.role === "user")!;
    sdk.applyViewOps(
      s.id,
      [{ kind: "replace", id: userNode.msg.seq, content: "replaced" }],
      "test edit",
    );
    expect(
      sdk
        .visibleNodes(sdk.projectView(s.id))
        .find((n) => n.msg.role === "user")!.content,
    ).toBe("replaced");
    sdk.undoOp(s.id);
    expect(
      sdk
        .visibleNodes(sdk.projectView(s.id))
        .find((n) => n.msg.role === "user")!.content,
    ).toBe("hello");
    sdk.redoOp(s.id);
    expect(
      sdk
        .visibleNodes(sdk.projectView(s.id))
        .find((n) => n.msg.role === "user")!.content,
    ).toBe("replaced");
  });

  test("createAgent delegates to the same turn runner with a non-bundled provider plugin", async () => {
    // a real turn's buildRegistry loads plugins from config, so write a real
    // plugin file + config into the tmp dir — no network, real plugin path
    const pluginPath = join(dir, "mock-provider.ts");
    writeFileSync(
      pluginPath,
      `export default {
        name: "mock-provider",
        providers: {
          async *mocksdk() {
            yield { type: "text", delta: "hi" };
            yield { type: "done", reason: "stop" };
          },
        },
      };\n`,
    );
    writeFileSync(
      join(dir, "mock-provider.plugin.json"),
      JSON.stringify({
        id: "mock-provider",
        version: "1.0.0",
        entry: "mock-provider.ts",
        permissions: ["provider"],
        contributes: { providers: ["mocksdk"] },
      }),
    );
    writeFileSync(
      process.env.FOX_AGENT_CONFIG!,
      `provider = "mocksdk"\nmodel = "m1"\napiKey = "sk-test"\nplugins = [${JSON.stringify(pluginPath)}]\n`,
    );
    const { createAgent } = await import("../src/sdk.ts");
    const agent = await createAgent({ cwd: "/tmp" });
    try {
      const res = await agent.run("hi");
      expect(res.text).toBe("hi");
      expect(res.reason).toBe("stop");
    } finally {
      await agent.close();
    }
  }, 30_000);
});
