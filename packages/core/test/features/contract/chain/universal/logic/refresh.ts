import type { Ctx, In } from "../../../../../../src/index.ts"
import { entries, loadEntries, type refresh } from "./contract.ts"
export async function run(input: In<typeof refresh>, ctx: Ctx<{ operation: typeof refresh }>) {
  await ctx.state(entries, input).set(await ctx.call(loadEntries, input))
  return null
}
