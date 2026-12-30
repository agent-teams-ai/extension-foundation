import type { Ctx, In } from "@extension-foundation/core";
import { notifyNow, pages } from "./contract";

export async function run(input: In<typeof notifyNow>, ctx: Ctx<{ operation: typeof notifyNow }>) {
  await ctx.notify({ to: "me", title: "Desk is ready", open: pages.link(input) });
  return null;
}
