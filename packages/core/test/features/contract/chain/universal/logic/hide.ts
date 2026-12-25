import type { Ctx, In } from "../../../../../../src/features/contract/index.ts"
import { entries, type hide } from "./contract.ts"
export async function run(input: In<typeof hide>, ctx: Ctx<{ operation: typeof hide }>) {
  await ctx.state(entries, input).set([])
  return null
}
