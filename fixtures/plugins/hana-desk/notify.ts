import { defineNeeds, notify, type Ctx } from "@extension-foundation/core";
import { pages } from "./contract";

const needs = defineNeeds(notify);
export async function run(ctx: Ctx<{ needs: typeof needs }>) {
  await ctx.notify({ to: "me", title: "Desk is ready", open: pages.link({ projectId: "p1" }) });
}
