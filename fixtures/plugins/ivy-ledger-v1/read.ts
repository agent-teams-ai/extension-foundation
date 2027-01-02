import type { Ctx } from "@extension-foundation/core";
import { ledger } from "./state";
export async function run(_input: unknown, ctx: Ctx<{}>) { return { total: (await ctx.state(ledger).read()).total, format: "total" }; }
