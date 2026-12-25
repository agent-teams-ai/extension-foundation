import type { Ctx } from "../../../../../src/features/contract/index.ts"
import { entries, readerNeeds, refreshed } from "./contract.ts"

export async function run(ctx: Ctx<{ needs: typeof readerNeeds }>) {
  const when: string = await ctx.state(refreshed).read()
  const total: number = await ctx.state(entries, { repositoryId: when }).read()
  const granted: true = ctx.can["bob/history/entries"]
  return void [total, granted]
}
