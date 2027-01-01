import type { Ctx, In } from "@extension-foundation/core";
import { create, status } from "./contract";

export async function run(input: In<typeof create>, ctx: Ctx<{ operation: typeof create }>) {
  const note = await ctx.issues.create({ project: input.projectId, title: input.title });
  await ctx.state(status).set("Created " + input.title);
  return note;
}
