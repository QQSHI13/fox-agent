/**
 * The `detached` spawn flag is off on Windows.
 *
 * Regression: on win32, `Bun.spawn(["pwsh.exe", …, "-Command", "echo hello"],
 * { detached: true, stdout: "pipe" })` produced an EMPTY stdout stream and
 * exit 0 — a Windows session reported "Shell output is being swallowed
 * entirely — even `echo hello` returns exit 0 with nothing". cmd.exe tolerated
 * the flag; pwsh did not. Windows has no process groups, so the flag also buys
 * nothing there (killTree walks the tree with taskkill /T).
 *
 * Measured verbatim from bun.exe 1.5.0 on Windows 10:
 *   [pwsh detached] exit=0 out=""      [pwsh plain] exit=0 out="hello\r\n"
 *   [cmd  detached] exit=0 out="hello"  [cmd  plain] exit=0 out="hello\r\n"
 */
import { describe, expect, test } from "bun:test";
import { shouldDetach, detachForTree } from "../src/tools/exec.ts";

describe("detached is POSIX-only", () => {
  test("win32 never detaches (it swallows pwsh output)", () => {
    expect(shouldDetach("win32")).toBe(false);
  });

  test("POSIX platforms detach, so killTree can signal the group", () => {
    expect(shouldDetach("linux")).toBe(true);
    expect(shouldDetach("darwin")).toBe(true);
  });

  test("the exported constant is computed from this host's platform", () => {
    expect(detachForTree).toBe(process.platform !== "win32");
  });
});
