import type { Ctx } from "@extension-foundation/core";
import { counter } from "./state";
export async function run(_input: unknown, ctx: Ctx<{}>) { return { value: (await ctx.state(counter).read()).amount, format: "amount" }; }
