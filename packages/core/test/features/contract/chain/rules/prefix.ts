import type { In, Next } from "../../../../../src/features/contract/index.ts"
import type { createTask } from "../projects/contract.ts"
export async function run(input: In<typeof createTask>, next: Next<typeof createTask>) { return next({ ...input, title: `[Team] ${input.title}` }) }
