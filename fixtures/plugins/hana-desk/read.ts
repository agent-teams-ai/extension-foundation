import type { Ctx } from "@extension-foundation/core";
import { read, status } from "./contract";

export async function run(_input: object, ctx: Ctx<{ operation: typeof read }>) {
  return ctx.state(status).read();
}
