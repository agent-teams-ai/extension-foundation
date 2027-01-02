import type { Ctx } from "@extension-foundation/core";
import { ledger } from "./state";
export async function run(_input: unknown, ctx: Ctx<{}>) { const value = await ctx.state(ledger).read(); return { total: value.total, format: "ledger" }; }
