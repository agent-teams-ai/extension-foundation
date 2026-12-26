import { compareSchemas, dataPlan, stateMapping } from "@extension-foundation/core"
import type { Manifest, ManifestState, Problem } from "@extension-foundation/core"
import { readArchive } from "../packing/index.ts"
import { problem } from "./answer.ts"

const guide = "https://github.com/agent-teams-ai/extension-foundation/blob/main/docs/architecture/changing-stored-data.md"
const at = (state: string): string => `/state/${state}`

const correction = (entry: ReturnType<typeof dataPlan>["problems"][number]): Problem => {
  const location = at(entry.state)
  switch (entry.code) {
    case "value-changed": return problem("state-needs-step", location,
      "old values may not fit the new schema; an explicit transformation is missing",
      `add steps/convert-value.ts with export default defineStep({ up, down, examples: [Value.Create(OldValue)] }); fill in both functions and append \"convert-value\": () => import(\"./steps/convert-value.ts\") to this state's steps; see ${guide}`)
    case "steps-changed": return problem("released-step-changed", location,
      "the released step names, order or reverse availability changed",
      "restore the released steps in their original order; append the change as a new named step")
    case "shape-changed": return problem("state-key-changed", location,
      "the key, owner scope or object identity changed",
      `declare a state with a new name and explicitly decide what happens to the previous data; see ${guide}`)
    case "name-taken": return problem("name-taken", location,
      "more than one state claims the same source, or a rename and an existing name claim different sources",
      "choose another renamedFrom so each old state has at most one new owner")
  }
}

const edited = (before: Manifest, after: Manifest, old: ManifestState, next: ManifestState): readonly Problem[] => {
  const warnings: Problem[] = []
  for (const step of old.steps ?? []) {
    const current = next.steps?.find(({ name }) => name === step.name)
    if (current === undefined) continue
    const previousDigest = before.files.find(({ path }) => path === step.file)?.digest
    const currentDigest = after.files.find(({ path }) => path === current.file)?.digest
    if (previousDigest !== currentDigest) warnings.push(problem("released-step-edited", at(next.id),
      `released step "${step.name}" has different built bytes; bundling alone can also cause this`,
      "keep the released step unchanged; put a new transformation in a new step at the end"))
  }
  return warnings
}

/** Presentation of the shared planner, never an alternative compatibility decision. */
export function dataChanges(before: Manifest, after: Manifest): {
  readonly problems: readonly Problem[]; readonly warnings: readonly Problem[]
} {
  const plan = dataPlan(before, after)
  const mapping = stateMapping(before, after)
  const problems = plan.problems.map(correction)
  const warnings = plan.drops.map((state) => problem("state-dropped", at(state),
    "this state has no successor; its records are retained only for an explicit rollback",
    "confirm the removal, or declare an unambiguous renamedFrom on its successor"))
  for (const { before: old, after: next } of mapping.pairs) {
    warnings.push(...edited(before, after, old, next))
    const appended = (next.steps?.length ?? 0) > (old.steps?.length ?? 0)
    if (!appended && !plan.problems.some(({ state }) => state === next.id)
      && compareSchemas(old.value, next.value).output === "breaking") {
      warnings.push(problem("rollback-may-fail", at(next.id),
        "new or modified records may not fit the old schema; static comparison cannot establish live record lineage",
        `append a step with an explicit down, or require an informed earlier-snapshot choice when preserving edits is unavailable; see ${guide}`))
    }
  }
  return { problems, warnings: warnings.toSorted((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : a.code < b.code ? -1 : a.code > b.code ? 1 : 0) }
}

/** The released package is inert input: no import, lookup, production read or migration. */
export async function againstArchive(file: string, manifest: Manifest): Promise<{
  readonly problems: readonly Problem[]; readonly warnings: readonly Problem[]
}> {
  const read = await readArchive(file)
  if ("problems" in read) return { problems: read.problems, warnings: [] }
  if (read.manifest.id !== manifest.id) return {
    problems: [problem("other-plugin", "--against", `the archive is for ${read.manifest.id}, not ${manifest.id}`,
      "give the last released archive of this plugin")], warnings: [],
  }
  return dataChanges(read.manifest, manifest)
}
