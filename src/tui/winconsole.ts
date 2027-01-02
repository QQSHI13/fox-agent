/**
 * Windows console mode: the switch that makes the TUI work on a native win32
 * console at all.
 *
 * On Unix a terminal speaks the VT protocol natively — `\x1b[?1049h` switches
 * to the alternate screen, SGR paints a theme, `?1000h` asks for mouse reports.
 * On Windows the console host starts with VT processing OFF: the same bytes are
 * painted literally (the alt screen never takes over, the theme is garbage) and
 * no mouse event is ever reported, which is exactly the reported symptom
 * ("native selection works, alt screen never takes over, clicks ignored").
 *
 * Two handles, two flags, both set with `SetConsoleMode`:
 *
 *   output (STD_OUTPUT_HANDLE, -11): ENABLE_VIRTUAL_TERMINAL_PROCESSING (0x0004)
 *     — interpret escape sequences on write. ENABLE_PROCESSED_OUTPUT (0x0001)
 *     must be on too; docs say VT processing is ignored without it.
 *     DISABLE_NEWLINE_AUTO_RETURN (0x0008) makes `\n` behave as on a Unix
 *     terminal (no implicit CR), which the absolute-positioned grid relies on.
 *   input (STD_INPUT_HANDLE, -10): ENABLE_VIRTUAL_TERMINAL_INPUT (0x0200)
 *     — translate key and mouse records into the same VT sequences the Unix
 *     decoder already understands. Mouse translation additionally needs the
 *     app to have asked for mouse tracking over the wire (`?1000h`/`?1002h`/
 *     `?1006h`), which `term.begin()` already emits.
 *
 * `enable()` is idempotent and must be callable MORE THAN ONCE: `term.begin()`
 * runs before `onKey()`, and `setRawMode(true)` reprograms the input handle
 * (that is what raw mode IS), which can drop the VT-input flag. The saved
 * "previous" modes are captured on the first call only, so a second call does
 * not mistake VT-on for the pristine state and leave it on after `end()`.
 *
 * Unverifiable from Linux: this file only runs on win32. Every call is wrapped
 * so a failure (not a console, a redirected handle, a stripped API) leaves the
 * old behaviour — plain writes — instead of throwing into the TUI.
 */
import { dlopen, FFIType, ptr } from "bun:ffi";

const STD_INPUT_HANDLE = -10;
const STD_OUTPUT_HANDLE = -11;
/** GetStdHandle's INVALID_HANDLE_VALUE as an unsigned u64 */
const INVALID_HANDLE = 0xffffffffffffffffn;

const ENABLE_PROCESSED_OUTPUT = 0x0001;
const ENABLE_VIRTUAL_TERMINAL_PROCESSING = 0x0004;
const DISABLE_NEWLINE_AUTO_RETURN = 0x0008;
const ENABLE_VIRTUAL_TERMINAL_INPUT = 0x0200;

const OUT_FLAGS =
  ENABLE_PROCESSED_OUTPUT |
  ENABLE_VIRTUAL_TERMINAL_PROCESSING |
  DISABLE_NEWLINE_AUTO_RETURN;
const IN_FLAGS = ENABLE_VIRTUAL_TERMINAL_INPUT;

type Kernel32 = {
  getStdHandle: (n: number) => bigint;
  getConsoleMode: (h: bigint, mode: Uint32Array) => number;
  setConsoleMode: (h: bigint, mode: number) => number;
};

let cachedLib: Kernel32 | null | undefined;

function kernel32(): Kernel32 | null {
  if (cachedLib !== undefined) return cachedLib;
  try {
    const lib = dlopen("kernel32.dll", {
      GetStdHandle: { args: [FFIType.i32], returns: FFIType.u64 },
      GetConsoleMode: { args: [FFIType.u64, FFIType.ptr], returns: FFIType.i32 },
      SetConsoleMode: { args: [FFIType.u64, FFIType.u32], returns: FFIType.i32 },
    });
    cachedLib = {
      getStdHandle: (n) => lib.symbols.GetStdHandle(n) as bigint,
      getConsoleMode: (h, mode) =>
        lib.symbols.GetConsoleMode(h, ptr(mode)) as number,
      setConsoleMode: (h, mode) =>
        lib.symbols.SetConsoleMode(h, mode) as number,
    };
  } catch {
    cachedLib = null;
  }
  return cachedLib;
}

/** Add `flags` to a handle's console mode. Returns the mode before we touched it. */
function setMode(k: Kernel32, handle: number, flags: number): number | null {
  const h = k.getStdHandle(handle);
  if (!h || h === INVALID_HANDLE) return null;
  const buf = new Uint32Array(1);
  if (!k.getConsoleMode(h, buf)) return null;
  const was = buf[0]!;
  if ((was & flags) !== flags && !k.setConsoleMode(h, was | flags)) return null;
  return was;
}

/** The modes captured before the TUI touched anything — first call wins. */
let saved: { out: number | null; input: number | null } | null = null;
/** Whether enable() has been called at least once; the restore is installed once. */
let installed = false;

/**
 * Turn on VT output and VT input for this process's console. Safe to call
 * repeatedly (see the header). Returns a function that puts both handles back
 * where they were.
 *
 * No-op on anything but win32, and a no-op when the handles are not consoles
 * (a pipe, a test harness, WSL — which is linux as far as this code cares).
 */
export function enableWinConsole(): () => void {
  if (process.platform !== "win32") return () => {};
  const k = kernel32();
  if (!k) return () => {};
  try {
    const out = setMode(k, STD_OUTPUT_HANDLE, OUT_FLAGS);
    const input = setMode(k, STD_INPUT_HANDLE, IN_FLAGS);
    // capture the PRISTINE modes, not the ones after an earlier enable(): a
    // second call must not turn "VT on" into the state we later restore
    if (!saved && (out !== null || input !== null)) saved = { out, input };
    installed = true;
  } catch {}
  return () => {
    if (!installed || !saved) return;
    try {
      for (const [handle, mode] of [
        [STD_OUTPUT_HANDLE, saved.out],
        [STD_INPUT_HANDLE, saved.input],
      ] as const) {
        if (mode === null) continue;
        const h = k.getStdHandle(handle);
        if (h && h !== INVALID_HANDLE) k.setConsoleMode(h, mode);
      }
    } catch {}
    saved = null;
    installed = false;
  };
}
