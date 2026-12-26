import type { Ctx, In } from "@extension-foundation/core";
import type { twice } from "./contract";
import type { creating } from "./needs";

export async function run(input: In<typeof twice>, ctx: Ctx<{ needs: typeof creating }>) {
  await ctx.issues.create({ project: "p1", title: "first" })
  await ctx.issues.create({ project: input.value, title: "second" })
  return { said: "done" }
}
