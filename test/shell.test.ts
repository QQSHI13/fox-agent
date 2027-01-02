/**
 * The shell is resolved, never hardcoded — and the thing that spawns commands
 * must agree with the thing that describes them to the model. Everything here
 * also has to hold on a machine that is not this one: macOS ships bash 3.2
 * with zsh as the login shell, and a minimal container may have /bin/sh alone.
 */
import { afterEach, describe, expect, test } from "bun:test";
import { accessSync, chmodSync, constants, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execDef } from "../src/tools/exec.ts";
import {
  shellArgv,
  shellKind,
  shellName,
  shellPath,
  windowsCandidates,
} from "../src/core/shell.ts";
import { lookupOnPath } from "../src/lsp/servers.ts";
import { buildRuntimeHeader } from "../src/loop/prompt.ts";
import { removeTmp } from "./fixtures/tmp.ts";

const WIN = process.platform === "win32";

/** Captured at load, the same moment `execDef` was built — mutations below must not affect it. */
const AMBIENT = shellName();
const savedShell = process.env.SHELL;
let seq = 0;

afterEach(() => {
  if (savedShell === undefined) delete process.env.SHELL;
  else process.env.SHELL = savedShell;
});

/** an executable that is unambiguously not a real shell, so a match means "$SHELL was read" */
function fakeShell(): { path: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), "fox-shell-"));
  const path = join(dir, "notabash");
  writeFileSync(path, "#!/bin/sh\nexit 0\n");
  chmodSync(path, 0o755);
  return { path, cleanup: () => removeTmp(dir) };
}

describe("shell resolution", () => {
  test("is an absolute, executable path — never a bare name that may not exist", () => {
    const p = shellPath();
    // win32 has no root "/": a drive-absolute path (C:\...) is the equivalent
    expect(WIN ? /^[A-Za-z]:[\\/]/.test(p) : p.startsWith("/")).toBe(true);
    expect(() => accessSync(p, constants.X_OK)).not.toThrow();
  });

  test("shellName is the path's basename, so the two can never disagree", () => {
    // a windows path ends with a backslash, not a slash
    const sep = WIN ? "\\" : "/";
    expect(shellPath().endsWith(`${sep}${shellName()}`)).toBe(true);
    expect(shellName()).not.toContain("/");
    expect(shellName()).not.toContain("\\");
  });

  test("$SHELL wins when it names something executable", () => {
    const fake = fakeShell();
    try {
      process.env.SHELL = fake.path;
      expect(shellPath()).toBe(fake.path);
      expect(shellName()).toBe("notabash");
    } finally {
      fake.cleanup();
    }
  });

  test("a $SHELL that is not there falls back to one that is", () => {
    process.env.SHELL = "/nonexistent/definitely-not-a-shell";
    expect(shellPath()).not.toBe("/nonexistent/definitely-not-a-shell");
    expect(() => accessSync(shellPath(), constants.X_OK)).not.toThrow();
  });

  test("an empty $SHELL is treated as unset, not as a shell named ''", () => {
    process.env.SHELL = "";
    expect(shellPath().length).toBeGreaterThan(1);
  });
});

describe("win32 candidate order: PowerShell before cmd.exe", () => {
  // cmd.exe cannot use a UNC directory as its cwd (it silently starts in
  // C:\Windows), so the chain must not reach it while PowerShell is available.
  test("pwsh, then powershell, then COMSPEC — and no bash", () => {
    const env = {
      SHELL: undefined,
      COMSPEC: "C:\\Windows\\system32\\cmd.exe",
    } as unknown as NodeJS.ProcessEnv;
    const list = windowsCandidates(env);
    expect(list).toEqual([
      "pwsh.exe",
      "powershell.exe",
      "C:\\Windows\\system32\\cmd.exe",
    ]);
    expect(list.some((c) => /bash/i.test(c))).toBe(false);
  });

  test("$SHELL still wins on win32 when set", () => {
    const env = {
      SHELL: "C:\\msys64\\usr\\bin\\bash.exe",
      COMSPEC: "C:\\Windows\\system32\\cmd.exe",
    } as unknown as NodeJS.ProcessEnv;
    expect(windowsCandidates(env)[0]).toBe("C:\\msys64\\usr\\bin\\bash.exe");
  });

  test("a missing COMSPEC leaves the PowerShell pair alone", () => {
    const env = { SHELL: undefined } as unknown as NodeJS.ProcessEnv;
    expect(windowsCandidates(env)).toEqual(["pwsh.exe", "powershell.exe"]);
  });
});

describe("shell argv: the flag spelling is per platform, never assumed", () => {
  test("POSIX shells take -c", () => {
    for (const p of ["/bin/sh", "/bin/bash", "/bin/zsh", "/usr/local/bin/fish"]) {
      expect(shellKind(p)).toBe("posix");
      expect(shellArgv("echo hi", p)).toEqual([p, "-c", "echo hi"]);
    }
  });

  test("cmd.exe takes /d /s /c — not -c", () => {
    expect(shellKind("C:\\Windows\\System32\\cmd.exe")).toBe("cmd");
    expect(shellArgv("dir", "C:\\Windows\\System32\\cmd.exe")).toEqual([
      "C:\\Windows\\System32\\cmd.exe",
      "/d",
      "/s",
      "/c",
      "dir",
    ]);
  });

  test("PowerShell takes -NoProfile -NonInteractive -Command", () => {
    for (const p of [
      "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
      "/usr/bin/pwsh",
    ]) {
      expect(shellKind(p)).toBe("powershell");
      const argv = shellArgv("Get-ChildItem", p);
      expect(argv.slice(0, 4)).toEqual([
        p,
        "-NoProfile",
        "-NonInteractive",
        "-Command",
      ]);
      // the script is the preamble plus the caller's command, on its own line
      // so a here-string in the command keeps its terminator at column 0
      expect(argv[4].endsWith("\nGet-ChildItem")).toBe(true);
    }
  });

  test("PowerShell output is unprefixed: wide buffer, no ANSI", () => {
    // Without this a `pwd` on a deep temp path came back truncated with "…"
    // (PS formats tables to a 120-column default when there is no console),
    // and `$PSStyle` colours the table green — both broke anything parsing it.
    const script = shellArgv("pwd", "C:\\pwsh.exe")[4];
    expect(script).toContain("$Host.UI.RawUI.BufferSize");
    expect(script).toMatch(/BufferSize.*4096/);
    expect(script).toMatch(/\$PSStyle[\s\S]*PlainText/);
    // guarded: Windows PowerShell 5.1 has no $PSStyle and would throw
    expect(script).toMatch(/\$null -ne \$PSStyle/);
  });

  test("the resolved shell's own argv is what exec would spawn", () => {
    const p = shellPath();
    expect(shellArgv("true")[0]).toBe(p);
    expect(shellArgv("true").length).toBeGreaterThanOrEqual(3);
  });
});

describe("PATH lookup: separators and PATHEXT are per platform", () => {
  test("a win32 PATH is ;-separated and needs the PATHEXT suffix", () => {
    const seen: string[] = [];
    const norm = (p: string) => p.replaceAll("\\", "/");
    const hit = lookupOnPath(
      "typescript-language-server",
      "C:\\a;C:\\b",
      ";",
      [".CMD", ".EXE", ""],
      (p) => {
        seen.push(p);
        return norm(p) === "C:/b/typescript-language-server.CMD";
      },
    );
    expect(hit).toBe(true);
    expect(seen.map(norm)).toContain(
      "C:/b/typescript-language-server.CMD",
    );
  });

  test("a POSIX PATH is :-separated with no suffix", () => {
    const hit = lookupOnPath(
      "tsc",
      "/usr/bin:/opt/bin",
      ":",
      [""],
      // join() uses the host separator, so assert against the path the walk
      // actually builds rather than an assumed slash
      (p) => p === join("/opt/bin", "tsc"),
    );
    expect(hit).toBe(true);
  });

  test("commandExists finds this platform's own shell on PATH", () => {
    // the shell we resolved is a real file, so it must be findable
    if (WIN) {
      // win32: ;-separated PATH and a PATHEXT suffix
      const dir = shellPath().replace(/[\\/][^\\/]+$/, "");
      const base = shellName().replace(/\.exe$/i, "");
      expect(lookupOnPath(base, dir, ";", [".EXE", ""])).toBe(true);
    } else {
      expect(lookupOnPath("sh", "/usr/bin:/bin", ":", [""])).toBe(true);
    }
  });
});

describe("what the model is told", () => {
  test("exec names this machine's shell rather than asserting bash", () => {
    expect(execDef.description).toStartWith(`Run a shell command (${AMBIENT})`);
  });

  test("that name comes from $SHELL, not from a hardcoded literal", async () => {
    const fake = fakeShell();
    try {
      process.env.SHELL = fake.path;
      // the description is frozen when the module is evaluated, so evaluate it
      // again under the new value — a literal "bash" would not move
      const spec = `../src/tools/exec.ts?shell=${++seq}`;
      const fresh = (await import(spec)) as {
        execDef: { description: string };
      };
      expect(fresh.execDef.description).toStartWith(
        "Run a shell command (notabash)",
      );
    } finally {
      fake.cleanup();
    }
  });

  test("the runtime header reports that same shell, as a runnable path", () => {
    const h = buildRuntimeHeader({
      sessionId: "s-shell",
      cwd: "/work",
      model: "gpt-4o-mini",
      tools: [],
    });
    const shell = /^os: .*shell=(\S+)$/m.exec(h)?.[1];
    expect(shell).toBeTruthy();
    expect(WIN ? /^[A-Za-z]:[\\/]/.test(shell!) : shell!.startsWith("/")).toBe(
      true,
    );
    expect(() => accessSync(shell!, constants.X_OK)).not.toThrow();
  });
});
