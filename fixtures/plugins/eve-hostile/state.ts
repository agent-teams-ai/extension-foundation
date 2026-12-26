import { attempt, defineState, type Ctx, type In } from "@extension-foundation/core";
import { Type } from "typebox";
import type { stateProbe } from "./contract";
import { outcome } from "./outcome";

// The ID of a state of dave/sender, written by hand.
const sent = defineState("dave/sender/sent", { value: Type.String(), initial: "" })

export async function run(_input: In<typeof stateProbe>, ctx: Ctx<{}>) {
  return outcome(await attempt((async () => ({ said: await ctx.state(sent).read() }))()))
}
