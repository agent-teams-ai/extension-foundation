import type { Ctx, Done } from "../../../../../src/features/contract/index.ts"
import { lastTask } from "./state.ts"
import type { createTask } from "../projects/contract.ts"
export async function run(done: Done<typeof createTask>, ctx: Ctx<{}>) { await ctx.state(lastTask).set(done.output.id) }
