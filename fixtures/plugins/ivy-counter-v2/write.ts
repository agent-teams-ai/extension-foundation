import type { Ctx, In } from "@extension-foundation/core";
import type { write } from "./contract";
import { counter } from "./state";
export async function run(input: In<typeof write>, ctx: Ctx<{}>) { await ctx.state(counter).set({ amount: input.value }); return { value: input.value }; }
