/**
 * The owner daemon's global config state: read, write, watch, hot-apply.
 *
 * One daemon per FOX_AGENT_HOME serves sessions in many directories, so its
 * own config is GLOBAL ONLY (`loadConfig({ globalOnly: true })` — no project
 * `fox-agent.toml`, no project `plugins`, no project AGENTS.md baked in). A
 * session's `projectInstructions` are computed from that session's own `cwd`
 * at turn time, never from the directory the daemon happened to start in.
 *
 * Three writers reach this state, and all three converge on `reload()`:
 *  1. external edit (editor save, git checkout, `fox plugin`) — caught by
 *     `fs.watch` on the config's DIRECTORY (so atomic rename-into-place is
 *     caught too), debounced, deduped by SHA-256 of the file bytes;
 *  2. an IPC write (`config.set` from a web surface or another client) — writes
 *     atomically through `saveConfigValues`, then reloads immediately; the
 *     watcher's later event sees the same hash and does nothing twice;
 *  3. an explicit `config.reload` request.
 *
 * A broken edit (mid-save invalid TOML, bad model) NEVER wipes the live config:
 * the last good `config`/`provider` stay serving turns, the error is reported
 * (and logged once per distinct bad content hash), and the next edit retries.
 */
import { watch, type FSWatcher } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { basename, dirname } from "node:path";
import {
  defaultConfig,
  effectiveConfigPath,
  loadConfig,
  resolveProfile,
  saveConfigValues,
  type Config,
} from "../core/config.ts";
import { loadProjectInstructions } from "../core/discovery.ts";
import type { ProviderConfig } from "../providers/types.ts";
import type { McpHost } from "../mcp/pool.ts";

export interface DaemonConfigSnapshot {
  path: string;
  hash: string;
  config: Config;
  provider: ProviderConfig;
}

export function providerFromConfig(c: Config): ProviderConfig {
  const p = resolveProfile(c);
  return {
    baseUrl: p.baseUrl,
    apiKey: p.apiKey,
    model: c.model,
    provider: p.format,
    label: p.label,
    headers: p.headers,
    sampling: {
      ...p.sampling,
      ...(c.reasoningEffort ? { reasoningEffort: c.reasoningEffort } : {}),
    },
    requestTimeoutMs: c.requestTimeoutMs,
  };
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** What counts as a change to the plugin set the daemon holds. */
const pluginKey = (c: Config) =>
  JSON.stringify([c.plugins ?? [], c.disabledPlugins ?? []]);
const mcpKey = (c: Config) => JSON.stringify(c.mcpServers ?? {});

export interface DaemonConfigController {
  current(): DaemonConfigSnapshot;
  /** Config for a turn on `sessionCwd`: global config + that cwd's AGENTS.md. */
  configFor(cwd?: string): Config;
  reload(reason: string, opts?: { plugins?: boolean }): Promise<{
    ok: boolean;
    changed: boolean;
    pluginsReloaded: boolean;
    error?: string;
    warnings: string[];
  }>;
  set(
    values: Record<string, unknown>,
    deleteKeys?: string[],
  ): Promise<{
    ok: boolean;
    config: Config;
    path: string;
    error?: string;
  }>;
  close(): void;
}

export function createDaemonConfig(opts: {
  configPath?: string;
  mcp: McpHost;
  onChange?: (
    snap: DaemonConfigSnapshot,
    info: { reason: string; pluginsReloaded: boolean },
  ) => void;
}): DaemonConfigController {
  const path = opts.configPath ?? effectiveConfigPath();
  // Only an EXPLICIT --config makes a missing file a ConfigError; the default
  // path (or FOX_AGENT_CONFIG) being absent is a normal fresh install and must
  // load defaults silently, not boot on a warning-bearing fallback.
  const explicitPath = opts.configPath;
  const loadGlobal = () =>
    loadConfig({
      ...(explicitPath ? { configPath: explicitPath } : {}),
      cwd: dirname(path),
      globalOnly: true,
    });
  let lastHash = "";
  let lastErrorHash = "";
  let bootError: string | undefined;
  let initialConfig: Config;
  try {
    initialConfig = loadGlobal();
  } catch (e) {
    // A daemon that refuses to boot on a typo'd config would take EVERY
    // window down. Start on defaults, keep watching, and hot-apply the fix
    // the moment the file parses again.
    bootError = (e as Error).message ?? String(e);
    initialConfig = defaultConfig({ warnings: [bootError] });
  }
  let snap: DaemonConfigSnapshot = {
    path,
    hash: "",
    config: initialConfig,
    provider: providerFromConfig(initialConfig),
  };

  async function applyPlugins(c: Config): Promise<void> {
    const { reloadPlugins, loadPlugins, setActivePlugins } = await import(
      "../plugins/load.ts"
    );
    const { bundledPlugins, bundledDisabled } = await import(
      "../plugins/bundled.ts"
    );
    const { registerPluginProviders } = await import("../tools/index.ts");
    const { setDisabledBundledProviders } = await import(
      "../providers/index.ts"
    );
    const { BUNDLED_PROVIDER_PLUGIN_NAMES } = await import(
      "../providers/bundled.ts"
    );
    reloadPlugins();
    const disabled = c.disabledPlugins ?? [];
    const loaded = await loadPlugins(
      c.plugins ?? [],
      // Global config dir ONLY: never the daemon's cwd, or a plugin could be
      // resolved out of whatever directory the daemon was spawned in.
      dirname(path),
      disabled,
    );
    const active = [
      ...bundledPlugins().filter((p) => !bundledDisabled(p.name, disabled)),
      ...loaded.plugins,
    ];
    setActivePlugins(active);
    registerPluginProviders(active);
    setDisabledBundledProviders(
      BUNDLED_PROVIDER_PLUGIN_NAMES.filter((n) =>
        bundledDisabled(n, disabled),
      ).map((n) => n.replace(/^bundled:/, "")),
    );
  }

  async function readAndHash(): Promise<{
    text: string;
    hash: string;
  } | null> {
    try {
      const text = await readFile(path, "utf8");
      return { text, hash: sha256(text) };
    } catch (e) {
      if ((e as NodeJS.ErrnoException)?.code === "ENOENT") return null;
      throw e;
    }
  }

  async function reload(
    reason: string,
    o: { plugins?: boolean } = {},
  ): Promise<{
    ok: boolean;
    changed: boolean;
    pluginsReloaded: boolean;
    error?: string;
    warnings: string[];
  }> {
    const file = await readAndHash();
    if (!file) {
      const error = `config file not found: ${path}`;
      return {
        ok: false,
        changed: false,
        pluginsReloaded: false,
        error,
        warnings: [error],
      };
    }
    const contentChanged = file.hash !== lastHash;
    if (!contentChanged && !o.plugins) {
      return {
        ok: true,
        changed: false,
        pluginsReloaded: false,
        warnings: snap.config.warnings,
      };
    }
    let next: Config;
    try {
      next = loadGlobal();
    } catch (e) {
      const error = (e as Error).message ?? String(e);
      if (file.hash !== lastErrorHash) {
        lastErrorHash = file.hash;
        process.stderr.write(
          `fox-agent: daemon keeping previous config — ${error}\n`,
        );
      }
      return {
        ok: false,
        changed: false,
        pluginsReloaded: false,
        error,
        warnings: [error],
      };
    }

    const wantPlugins = o.plugins === true || pluginKey(next) !== pluginKey(snap.config);
    let pluginsReloaded = false;
    if (wantPlugins) {
      await applyPlugins(next);
      pluginsReloaded = true;
    }

    const mcpChanged = mcpKey(next) !== mcpKey(snap.config);
    snap = { path, hash: file.hash, config: next, provider: providerFromConfig(next) };
    lastHash = file.hash;
    lastErrorHash = "";
    if (mcpChanged || pluginsReloaded) {
      opts.mcp.declare("daemon:config", next.mcpServers ?? {});
    }
    opts.onChange?.(snap, { reason, pluginsReloaded });
    return {
      ok: true,
      changed: contentChanged || pluginsReloaded,
      pluginsReloaded,
      warnings: next.warnings,
    };
  }

  // Seed lastHash and plugin baseline from the file we booted with. Plugins
  // load in the background: importing them must never delay the socket bind.
  void readAndHash()
    .then(async (f) => {
      if (closed) return;
      // A boot failure must NOT seed lastHash: the bad file was never applied,
      // and seeding it makes a FIX written before this async read resolves look
      // "unchanged" to the watcher's reload, which then returns early and the
      // daemon stays on defaults forever. macOS CI hit exactly that race.
      if (bootError) return;
      if (f) {
        lastHash = f.hash;
        snap = { ...snap, hash: f.hash };
      }
      try {
        await applyPlugins(snap.config);
        opts.mcp.declare("daemon:config", snap.config.mcpServers ?? {});
      } catch (e) {
        process.stderr.write(
          `fox-agent: daemon plugin load failed: ${(e as Error)?.message ?? e}\n`,
        );
      }
    })
    .catch(() => {});

  // Directory watch, not file watch: an atomic rename-into-place replaces the
  // inode, which silently detaches a `watch(file)` subscription after one save.
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  let watcher: FSWatcher | undefined;
  const base = basename(path);
  /** One debounced reload; the hash check inside `reload` makes a repeat free. */
  const scheduleReload = () => {
    if (closed) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      if (closed) return;
      void reload("watch").catch((e) =>
        process.stderr.write(
          `fox-agent: daemon config watch reload failed: ${(e as Error)?.message ?? e}\n`,
        ),
      );
    }, 150);
    timer.unref?.();
  };
  try {
    watcher = watch(dirname(path), { persistent: false }, (_ev, name) => {
      if (closed) return;
      // `name` is null on some platforms and an ABSOLUTE path on others
      // (FSEvents on darwin reports the full path), so compare basenames —
      // `n !== base` silently dropped every event on macOS, where the whole
      // hot-apply never fired.
      if (name !== null && basename(String(name)) !== base) return;
      scheduleReload();
    });
    watcher.on("error", () => {});
    watcher.unref();
  } catch {
    // A filesystem without inotify (some network mounts): explicit config.reload
    // and config.set still work, and the fallback poll below still notices
    // an external edit — just later.
  }
  // Belt and braces, the same shape the rest of the tree uses: `fs.watch` is
  // not reliable on every filesystem (macOS FSEvents can coalesce or drop an
  // event for a file written moments after the watch began). The reload is
  // deduped by content hash, so a poll that finds nothing costs one small read.
  const poll = setInterval(() => {
    if (closed) return;
    void reload("poll").catch(() => {});
  }, 2_500);
  poll.unref?.();

  return {
    current: () => snap,
    configFor: (cwd?: string) => {
      const c = snap.config;
      const dir = cwd || process.cwd();
      return {
        ...c,
        projectInstructions: loadProjectInstructions(dir),
      };
    },
    reload,
    set: async (values, deleteKeys = []) => {
      const before = await readAndHash();
      const patch: Record<string, unknown> = { ...values };
      for (const k of deleteKeys) patch[k] = undefined;
      try {
        saveConfigValues(patch, path);
      } catch (e) {
        return {
          ok: false,
          config: snap.config,
          path,
          error: (e as Error).message ?? String(e),
        };
      }
      // plugin reload is diff-driven inside reload() (pluginKey), not forced
      const r = await reload("set");
      if (!r.ok) {
        // Never leave a config on disk that the daemon itself rejected.
        if (before) await writeFile(path, before.text, { mode: 0o600 }).catch(() => {});
        return {
          ok: false,
          config: snap.config,
          path,
          error: r.error ?? "reload failed after set",
        };
      }
      return { ok: true, config: snap.config, path };
    },
    close: () => {
      closed = true;
      if (timer) clearTimeout(timer);
      clearInterval(poll);
      try {
        watcher?.close();
      } catch {}
    },
  };
}
