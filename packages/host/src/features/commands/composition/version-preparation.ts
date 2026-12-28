import type { DataPlan } from "@extension-foundation/core"
import { Effect } from "effect"
import type { StateSets } from "../../installations/contracts/state-sets.ts"
import type { PluginKey } from "../../installations/contracts/installations.ts"
import type { NewerVersions } from "../../newer-versions/contracts/newer-versions.ts"
import type { DataOf, VersionChanges } from "../../version-changes/contracts/version-changes.ts"

export interface StageCompleted {
  readonly status: "staged"
  readonly set: string
  readonly digest: string
}
export type Preparation =
  | { readonly kind: "fresh"; readonly key: PluginKey; readonly to: DataOf }
  | ({ readonly kind: "migrate" } & Parameters<VersionChanges["migrate"]>[0])
  | ({ readonly kind: "take-back" } & Parameters<VersionChanges["takeBack"]>[0])
interface Dependencies {
  readonly versionChanges: VersionChanges
  readonly stateSets: StateSets
  readonly newerVersions: NewerVersions
}
export interface PlanInput { readonly from: DataOf; readonly to: DataOf; readonly later?: DataOf }

/** A review snapshot only. It grants no stage or publication authority. */
const plan = (changes: VersionChanges, input: PlanInput): DataPlan => {
  const current = changes.data(input.from.manifest, input.to.manifest)
  const later = input.later === undefined ? undefined : changes.data(input.later.manifest, input.to.manifest)
  const drops = [...new Set([...current.drops, ...(later?.drops ?? []), ...(later?.problems.map((problem) => problem.state) ?? [])])].toSorted()
  return Object.freeze({
    set: input.later === undefined ? current.set : "copy",
    steps: Object.freeze(current.steps.map((step) => Object.freeze({ ...step }))),
    drops: Object.freeze(drops),
    problems: Object.freeze(current.problems.map((problem) => Object.freeze({ ...problem }))),
  })
}

/** No admission, review or publication owner. I7 must freshly observe and CAS after this returns. */
export function createVersionPreparation({ versionChanges, stateSets, newerVersions }: Dependencies) {
  const prepare = (input: Preparation) => Effect.gen(function* () {
    if (input.kind === "fresh") {
      yield* stateSets.stage({ key: input.key, set: input.to.set, digest: input.to.digest, manifest: input.to.manifest }, () => Effect.void)
    } else if (input.kind === "migrate") {
      // The delegate owns the sole stage call. Never pre-stage its target with an empty callback.
      yield* versionChanges.migrate(input)
    } else {
      yield* versionChanges.takeBack(input)
    }
    // Process-local evidence of completed work, never a reconstruction from durable stageClaimed.
    return Object.freeze({ status: "staged" as const, set: input.to.set, digest: input.to.digest })
  })
  return Object.freeze({
    plan: (input: PlanInput) => plan(versionChanges, input),
    prepare,
    affected: versionChanges.affected,
    oneWay: versionChanges.oneWay,
    newer: newerVersions.find,
  })
}
