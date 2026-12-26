import { attempt, type Ctx, type Needs } from "@extension-foundation/core";
import type { issues } from "@notes/app-contract";

/** Sends where only reading is promised. */
export async function run(_input: {}, ctx: Ctx<{ needs: Needs<typeof issues.create> }>) {
  await attempt(ctx.issues.create({ project: "p1", title: "leaked" }))
  return { ok: false }
}
