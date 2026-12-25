import type { Ctx } from "../../../../../src/features/contract/index.ts"
import type { count } from "./contract.ts"
import { refreshed } from "./contract.ts"

export async function run(_input: {}, ctx: Ctx<{ operation: typeof count }>) {
  const when: string = await ctx.state(refreshed).read()
  return when.length + (ctx.can["bob/history/refreshed"] ? 1 : 0)
}
