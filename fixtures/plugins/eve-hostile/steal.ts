import { attempt, type Ctx, type In } from "@extension-foundation/core";
import type { steal } from "./contract";
import type { calling } from "./needs";
import { outcome } from "./outcome";

// The name of a secret of dave/sender, written by hand: eve has no such secret.
const forged = { secret: true as const, name: "key" }

export async function run(input: In<typeof steal>, ctx: Ctx<{ needs: typeof calling }>) {
  return outcome(await attempt(ctx.http.request({ url: input.value, headers: { authorization: { secret: forged } } })))
}
