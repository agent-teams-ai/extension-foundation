// local-task.ts: replace, used only when the user chooses it
import type { createTask } from "@acme/projects-contract";
import type { In } from "@extension-foundation/core";

export async function run(input: In<typeof createTask>) {
  return { id: "local-1", title: input.title }
}
