// prefix.ts: wrap
import type { createTask } from "@acme/projects-contract";
import type { In, Next } from "@extension-foundation/core";

export async function run(input: In<typeof createTask>, next: Next<typeof createTask>) {
  return next({ ...input, title: `[Team] ${input.title}` })
}
