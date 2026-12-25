import type { Ctx } from "../../../../../src/index.ts"
import { refreshed } from "./contract.ts"
export async function run(ctx: Ctx<{}>) { await ctx.state(refreshed).set(new Date().toISOString()) }
