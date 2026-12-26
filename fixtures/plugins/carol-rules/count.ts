// count.ts: observe
import type { createTask } from "@acme/projects-contract";
import type { Ctx, Done } from "@extension-foundation/core";
import { lastTask } from "./state";

export async function run(done: Done<typeof createTask>, ctx: Ctx<{}>) {
  await ctx.state(lastTask).set(done.output.id)
}
