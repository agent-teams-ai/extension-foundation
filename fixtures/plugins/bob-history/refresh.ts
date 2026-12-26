// refresh.ts: background work
import type { Ctx } from "@extension-foundation/core";
import { refreshed } from "./contract";

export async function run(ctx: Ctx<{}>) {
  await ctx.state(refreshed).set(new Date().toISOString())
}
