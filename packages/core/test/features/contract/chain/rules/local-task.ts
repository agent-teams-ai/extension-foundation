import type { In } from "../../../../../src/index.ts"
import type { createTask } from "../projects/contract.ts"
export async function run(input: In<typeof createTask>) { return { id: "local-1", title: input.title } }
