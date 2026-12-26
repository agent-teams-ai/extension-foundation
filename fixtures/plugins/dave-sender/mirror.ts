import type { Ctx, Emitted } from "@extension-foundation/core";
import type { mirrorNeeds } from "./contract";

export async function run(event: Emitted<{ id: string }>, ctx: Ctx<{ needs: typeof mirrorNeeds }>) {
  await ctx.http.request({ url: `${ctx.settings.url}/saved/${event.data.id}`, method: "POST" })
}
