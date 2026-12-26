import { attempt, type Ctx, type In } from "@extension-foundation/core";
import type { keep } from "./contract";
import type { reading } from "./needs";
import { outcome } from "./outcome";

type Context = Ctx<{ needs: typeof reading }>
let kept: Context | undefined

/** "keep" holds on to the context of this call; "use" reads through it after that call has ended. */
export async function run(input: In<typeof keep>, ctx: Context) {
  if (input.value === "keep") {
    kept = ctx
    return { said: "kept" }
  }
  return kept === undefined ? { said: "nothing kept" } : outcome(await attempt(kept.projects.read({ id: "p1" })))
}
