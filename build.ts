// fox-agent build: single-binary compile straight from source (no dist intermediates).
//
// --bytecode caches compiled JS bytecode in the binary (measured: TTFF ~2x
// faster, ~6MB less idle PSS); --minify is a small extra win on top.
//
// Two build-time stubs drop dependency code that is unreachable from anything
// fox actually does, without touching package.json — the packages stay
// installed, typechecked and upgradable, they just never enter the binary:
//
//   @ai-sdk/gateway   the `ai` barrel's global-default-provider path; fox always
//                     passes an explicit provider model (see build/stubs/)
//   MCP ajv validator client-side tool `outputSchema` pre-compilation only
//
// Measured on the minified payload: 1557KB -> 1342KB (-215KB, -13.8%).
// `alias` is silently ignored by Bun 1.4.4's Bun.build, so these are resolve
// plugins. Keep them in sync with build/stubs/.
//
// `trim: true` removes the Bun/Node APIs the program never calls. Measured on
// the minified binary: 170 MB -> 93 MB (-45%) with no runtime cost — the
// remaining code is identical, only the unused runtime surfaces are gone.
// Two consequences: a trimmed executable no longer reads bunfig.toml, and a
// removed API throws ERR_FEATURE_REMOVED naming the flag that puts it back.
//
// Released binaries are built by this script too: release.yml runs
// `bun run build -- --target=… --outfile …`, so a release cannot drift from a
// local `bun run build`. `--target` cross-compiles (any
// Bun.Build.CompileTarget, e.g. bun-linux-arm64); `--outfile` defaults to
// bin/fox.
import { resolve } from "node:path";

const root = import.meta.dir;

/** Read a `--flag value` or `--flag=value` from the script's argv. */
function arg(name: string): string | undefined {
  const argv = Bun.argv.slice(2);
  const eq = `--${name}=`;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === `--${name}`) return argv[i + 1];
    if (a.startsWith(eq)) return a.slice(eq.length);
  }
  return undefined;
}

/** Redirect a module specifier to a stub file at bundle time. */
function stub(id: RegExp, file: string): Bun.BunPlugin {
  const path = resolve(root, file);
  return {
    name: `stub:${file}`,
    setup(build) {
      build.onResolve({ filter: id }, () => ({ path }));
    },
  };
}

const target = arg("target");
const outfile = resolve(root, arg("outfile") ?? "bin/fox");

// A variable, not an object literal: `trim` is a 1.5 flag this repo's pinned
// bun-types (1.4.4) does not declare yet, and excess-property checking only
// fires on fresh literals.
const compileOptions: {
  outfile: string;
  trim: boolean;
  target?: Bun.Build.CompileTarget;
} = {
  outfile,
  trim: true,
  // omitted = host platform; the value is a Bun.Build.CompileTarget
  // (`bun-linux-x64`, `bun-darwin-arm64`, …), validated by Bun.build itself.
  ...(target ? { target: target as Bun.Build.CompileTarget } : {}),
};

const result = await Bun.build({
  entrypoints: [resolve(root, "src/cli.ts")],
  target: "bun",
  minify: true,
  bytecode: true,
  compile: compileOptions,
  plugins: [
    stub(/^@ai-sdk\/gateway$/, "build/stubs/ai-sdk-gateway.ts"),
    stub(/ajv-provider\.js$/, "build/stubs/mcp-ajv-validator.ts"),
  ],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
