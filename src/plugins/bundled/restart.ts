/**
 * `/restart` — re-exec fox-agent so a rebuilt binary takes effect.
 *
 * Ships as a bundled plugin rather than a built-in command because that is where
 * it belongs: its whole job is to reach a host capability (`core/restart.ts`),
 * which is exactly the seam plugins use. `disabledPlugins = ["restart"]` turns it
 * off like any other contribution.
 *
 * The host does the work. A plugin cannot tear down the terminal it is painting
 * into, release the turn lock, or re-exec the process on its own — and doing it
 * from plugin code would mean every future contributor re-deriving that order.
 */
import type { FoxPlugin } from "../types.ts";
import { canRestart, requestRestart } from "../../core/restart.ts";

export const restartPlugin: FoxPlugin = {
  name: "bundled:restart",
  commands: [
    {
      name: "/restart",
      description:
        "restart fox-agent in place, keeping the session (picks up a rebuilt binary)",
      run: (_arg, ctx) => {
        if (!canRestart()) {
          // No host at all: a piped run or `-p`, which has nothing to tear
          // down. (A host that cannot re-exec is NOT a refusal — it tears down
          // and prints the command to come back, see app.ts.)
          return {
            handled: true,
            output:
              "restart is only available in the TUI — from a script, relaunch fox yourself",
          };
        }
        const refusal = requestRestart(ctx.sessionId);
        if (refusal) return { handled: true, output: refusal };
        return { handled: true };
      },
    },
  ],
};
