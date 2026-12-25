import type { In, Out } from "../../../../../src/features/contract/index.ts"
import type { createTask } from "./contract.ts"
import type { TaskCtx } from "./needs.ts"
export async function run(input: In<typeof createTask>, ctx: TaskCtx): Promise<Out<typeof createTask>> {
  const issue = await ctx.issues.create({ project: input.projectId, title: input.title })
  return { id: issue.id, title: input.title }
}
