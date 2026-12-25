import { defineNeeds, type Ctx } from "../../../../src/features/contract/index.ts"
import { refreshed as theirs } from "../chain/readable/contract.ts"

const needs = defineNeeds(theirs)
const nothing = defineNeeds()

export async function read(ctx: Ctx<{ needs: typeof needs }>) {
  return await ctx.state(theirs).read()
}
export function refused(ctx: Ctx<{ needs: typeof needs }>, empty: Ctx<{ needs: typeof nothing }>) {
  // @ts-expect-error reading without a need
  empty.state(theirs)
  // @ts-expect-error nobody writes the state of another plugin
  ctx.state(theirs).set("x")
  // @ts-expect-error nor updates it
  ctx.state(theirs).update((current: string) => current)
}
