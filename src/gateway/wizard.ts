/**
 * Server-side multi-step prompt walker for the in-daemon gateway.
 *
 * Slash commands and tool `UiBridge` wizards describe their steps with
 * `UiStep` — including DYNAMIC fields (`options(answers)`, `initial(answers)`,
 * `hint(answers)`, `skipIf(answers)`) and the `other…` custom-option row. Those
 * closures cannot cross a WebSocket, so the state lives here in the daemon and
 * the browser is sent a serialisable view of the CURRENT step only.
 *
 * The step rules mirror `src/tui/wizard.ts` (one source for field resolution:
 * `core/ui.ts`) so a wizard behaves the same in a browser as in a terminal.
 */
import {
  isCustomOption,
  resolveField,
  visibleOptions,
  type UiStep,
} from "../core/ui.ts";

export interface PromptView {
  id: string;
  title: string;
  /** 1-based position of the current step and total non-skipped count. */
  step: number;
  total: number;
  label: string;
  kind: "text" | "select";
  hint?: string;
  secret?: boolean;
  allowEmpty?: boolean;
  initial?: string;
  /** Options for the current select step (filtered by `filter` if given). */
  options?: { value: string; label: string }[];
  /** True while a custom "other…" text box is open for this select step. */
  entering?: boolean;
}

export class PromptSession {
  idx: number;
  answers: Record<string, string> = {};
  filter = "";
  sel = 0;
  entering = false;
  private snap: { idx: number; opts: { value: string; label: string }[] } | null =
    null;

  constructor(
    readonly id: string,
    readonly sessionId: string,
    readonly title: string,
    readonly steps: UiStep[],
    private done: (answers: Record<string, string> | null) => void,
  ) {
    this.idx = this.nextLive(0, 1);
    if (this.idx >= steps.length) throw new Error("prompt has no live steps");
    this.enterStep();
  }

  private nextLive(from: number, dir: 1 | -1): number {
    let i = from;
    while (
      i >= 0 &&
      i < this.steps.length &&
      this.steps[i]!.skipIf?.(this.answers)
    )
      i += dir;
    return i;
  }

  private enterStep(): void {
    const st = this.steps[this.idx]!;
    this.filter = "";
    this.entering = false;
    const all = resolveField(st.options, this.answers) ?? [];
    this.snap = { idx: this.idx, opts: all };
    if (st.kind === "select") {
      const initial =
        this.answers[st.key] ?? resolveField(st.initial, this.answers);
      const i = all.findIndex((o) => o.value === initial);
      const prefill = i < 0 && st.custom === true && initial ? initial : null;
      this.sel = i >= 0 ? i : prefill !== null ? all.length : 0;
      this.entering = prefill !== null;
    } else {
      this.sel = 0;
    }
  }

  private options(): { value: string; label: string }[] {
    const st = this.steps[this.idx]!;
    const all =
      (this.snap && this.snap.idx === this.idx
        ? this.snap.opts
        : resolveField(st.options, this.answers)) ?? [];
    return visibleOptions(
      all,
      this.filter,
      st.kind === "select" && st.custom === true,
    );
  }

  view(): PromptView {
    const st = this.steps[this.idx]!;
    const liveTotal = this.steps.filter((s, i) => {
      // Count steps that are live given current answers plus prior steps
      if (i <= this.idx) return true;
      return !s.skipIf?.(this.answers);
    }).length;
    const v: PromptView = {
      id: this.id,
      title: this.title,
      step: this.idx + 1,
      total: Math.max(liveTotal, this.idx + 1),
      label: st.label,
      kind: this.entering ? "text" : st.kind,
      allowEmpty: st.allowEmpty !== false,
    };
    const hint = resolveField(st.hint, this.answers);
    if (hint) v.hint = hint;
    if (st.secret && !this.entering) v.secret = true;
    if (st.kind === "text" && !this.entering) {
      v.initial = this.answers[st.key] ?? resolveField(st.initial, this.answers) ?? "";
    }
    if (st.kind === "select" && !this.entering) {
      v.options = this.options().map((o) => ({ value: o.value, label: o.label }));
    }
    if (this.entering) v.entering = true;
    return v;
  }

  /**
   * Advance or cancel. For select steps pass `index` (into `view().options`) or
   * `value` (an option value / free text when `entering` or `custom`).
   */
  answer(input: {
    index?: number;
    value?: string;
    filter?: string;
    custom?: boolean;
    /** Preview filter only — update list without consuming the answer. */
    filterOnly?: boolean;
  }): boolean {
    const st = this.steps[this.idx]!;
    if (input.filter !== undefined) this.filter = input.filter;
    if (input.filterOnly) {
      if (st.kind === "select" && !this.entering) this.sel = 0;
      return false;
    }

    if (st.kind === "select" && !this.entering) {
      // Jump to custom text box?
      if (input.custom === true) {
        if (typeof input.value === "string" && input.value.trim()) {
          // A typed custom answer, not a request to open the box (`ui.js` sends
          // {value: q, custom: true} expecting q to be committed).
          this.answers[st.key] = input.value;
        } else {
          this.entering = true;
          return false;
        }
      } else {
        const opts = this.options();
        let chosen: { value: string; label: string } | undefined;
        if (typeof input.index === "number" && opts[input.index]) {
          chosen = opts[input.index];
          this.sel = input.index!;
        } else if (typeof input.value === "string" && input.value !== "") {
          chosen = opts.find((o) => o.value === input.value);
        }
        if (!chosen) return false;
        if (isCustomOption(chosen)) {
          this.entering = true;
          return false;
        }
        this.answers[st.key] = chosen.value;
      }
    } else {
      const typed = (input.value ?? "").trim();
      if (!typed) {
        if (this.entering) {
          // empty custom box backs out to the option list, like TUI
          this.entering = false;
          return false;
        }
        if (st.allowEmpty === false) return false;
      }
      this.answers[st.key] = input.value ?? "";
    }

    const next = this.nextLive(this.idx + 1, 1);
    if (next < this.steps.length) {
      this.idx = next;
      this.enterStep();
      return false;
    }
    this.done(this.answers);
    return true;
  }

  cancel(): void {
    this.done(null);
  }
}
