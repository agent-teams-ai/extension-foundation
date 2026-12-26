import { attempt, type Ctx, type In } from "@extension-foundation/core";
import type { local } from "./contract";
import type { calling } from "./needs";
import { outcome } from "./outcome";

export async function run(input: In<typeof local>, ctx: Ctx<{ needs: typeof calling }>) {
  return outcome(await attempt(ctx.http.request({ url: input.value })))
}
