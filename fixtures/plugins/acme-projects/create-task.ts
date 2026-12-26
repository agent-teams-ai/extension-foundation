// create-task.ts: the operation itself
import type { In, Out } from "@extension-foundation/core";
import type { createTask } from "./contract";
import type { TaskCtx } from "./needs";

export async function run(input: In<typeof createTask>, ctx: TaskCtx): Promise<Out<typeof createTask>> {
  const issue = await ctx.issues.create({ project: input.projectId, title: input.title })
  return { id: issue.id, title: input.title }
}
