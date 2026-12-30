import type { Ctx } from "@extension-foundation/core";
import { sent } from "./contract";
export async function run(_input: unknown, ctx: Ctx<{}>) { return { value: await ctx.state(sent).read() }; }
