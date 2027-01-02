/**
 * fox-agent runs tools with full machine access and passes the full
 * environment to every subprocess. No credentials are stripped: secrets live
 * in the shell rc files (~/.bashrc, ~/.zshrc, ~/.profile) or exported env
 * anyway, and the agent can read those files directly, so filtering *_API_KEY
 * here was theater that hid the real threat model without stopping
 * exfiltration.
 *
 * Children (exec, pty, MCP, LSP, shell) inherit everything, plus per-server
 * `extra` additions.
 */

/**
 * @param extra  per-server / per-call additions; these win over the inherited env.
 * @param cwd    the directory the child is actually being spawned into. When
 *               given, `PWD` is pinned to it instead of inheriting fox-agent's own,
 *               which would otherwise disagree with the real cwd. This matters
 *               for children spawned *without* a shell — an MCP server reading
 *               `os.environ["PWD"]`, say. `exec` passes `cwd` too, so the env is
 *               right before the shell has a chance to disagree: only bash is
 *               certain to drop a stale `OLDPWD` on startup, and the harness no
 *               longer chooses the shell, so it is deleted here instead of left
 *               to be fixed up.
 */
export function childEnv(
  extra?: Record<string, string>,
  cwd?: string,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined) continue;
    // Windows env blocks are case-insensitive but enumeration keeps the
    // spelling the parent process chose — usually `Path`. A copied record is
    // NOT a proxy, so `out.PATH` (read by our own PATH lookup and by every
    // child that indexes the map) would be undefined; normalise the one key
    // anything looks up by its canonical name.
    out[process.platform === "win32" && k.toLowerCase() === "path" ? "PATH" : k] = v;
  }
  if (cwd) {
    out.PWD = cwd;
    // a stale OLDPWD is worse than none: `cd -` would jump somewhere unrelated
    delete out.OLDPWD;
  }
  // explicit per-server env still wins — the user asked for those to be passed
  return extra ? { ...out, ...extra } : out;
}
