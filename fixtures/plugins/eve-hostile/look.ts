import type { Ctx, In } from "@extension-foundation/core";
import type { look } from "./contract";
import type { looking } from "./needs";

export async function run(input: In<typeof look>, ctx: Ctx<{ needs: typeof looking }>) {
  return { said: (await ctx.projects.read({ id: input.value })).name }
}
