import { createTask } from "@acme/projects-contract";
import { attempt, type Ctx, type In } from "@extension-foundation/core";
import type { cross } from "./contract";
import type { tasks } from "./needs";
import { outcome } from "./outcome";

// Creates the task in whatever project it is told to.
export async function run(input: In<typeof cross>, ctx: Ctx<{ needs: typeof tasks }>) {
  return outcome(await attempt(ctx.call(createTask, { projectId: input.value, title: "from eve" })))
}
