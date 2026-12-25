import type { Ctx, In } from "../../../../../../src/features/contract/index.ts"
import type { loadEntries } from "../logic/contract.ts"
import type { notesNeeds } from "./needs.ts"
export async function run(input: In<typeof loadEntries>, ctx: Ctx<{ needs: typeof notesNeeds }>) {
  const list = await ctx.notes.list({ notebook: input.subject })
  return list.map(n => ({ id: n.id, text: n.body }))
}
