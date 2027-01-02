import type { Ctx, In } from "@extension-foundation/core";
import type { write } from "./contract";
import { ledger } from "./state";
export async function run(input: In<typeof write>, ctx: Ctx<{}>) { await ctx.state(ledger).set({ total: input.total, note: "v2" }); return { total: input.total }; }
