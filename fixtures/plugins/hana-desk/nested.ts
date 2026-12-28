import type { Ctx, In } from "@extension-foundation/core";
import { nested, status } from "./contract";

export async function run(input: In<typeof nested>, ctx: Ctx<{ operation: typeof nested }>) {
  await ctx.state(status).set("Nested " + input.note.title);
  return null;
}
