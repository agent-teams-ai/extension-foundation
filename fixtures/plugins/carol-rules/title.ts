// title.ts: check, sees the title that prefix.ts has changed
import type { createTask } from "@acme/projects-contract";
import type { In, Verdict } from "@extension-foundation/core";

export async function run(input: In<typeof createTask>): Promise<Verdict> {
  return input.title.length <= 40 ? true : { refuse: "The title is too long" }
}
