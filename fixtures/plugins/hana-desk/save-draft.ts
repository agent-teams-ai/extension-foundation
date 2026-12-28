import type { Ctx, In } from "@extension-foundation/core";
import { draft, saveDraft } from "./contract";

export async function run(input: In<typeof saveDraft>, ctx: Ctx<{ operation: typeof saveDraft }>) {
  await ctx.state(draft, { projectId: input.projectId }).set({ text: input.text });
  return null;
}
