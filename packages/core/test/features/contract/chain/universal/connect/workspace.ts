import type { Ctx, In } from "../../../../../../src/features/contract/index.ts"
import type { loadEntries } from "../logic/contract.ts"
import type { workspaceNeeds } from "./needs.ts"
// connect/workspace.ts: how Workspace answers the request
export async function run(input: In<typeof loadEntries>, ctx: Ctx<{ needs: typeof workspaceNeeds }>) {
  const log = await ctx.projects.history({ id: input.subject })
  return log.map(e => ({ id: e.id, text: e.title }))
}
