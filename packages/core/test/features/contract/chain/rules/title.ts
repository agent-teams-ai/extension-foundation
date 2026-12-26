import type { In, Verdict } from "../../../../../src/features/contract/index.ts"
import type { createTask } from "../projects/contract.ts"
export async function run(input: In<typeof createTask>): Promise<Verdict> { return input.title.length <= 40 ? true : { refuse: "The title is too long" } }
