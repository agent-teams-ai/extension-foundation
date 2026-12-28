import { Clock, Effect } from "effect"
import { sameRequester } from "../../domain/operation.ts"
import type { ReviewAccess } from "../records/review-access.ts"
import type { Failure } from "../ports/failures.ts"
import type { AdmissionFacts, PendingDraft, PluginKey } from "../ports/records.ts"
import { selectionFactBytes } from "../records/selection-facts.ts"
import type { Guarding } from "../records/guard.ts"
import { refuse, requireManage } from "../records/guard.ts"

/** Runs at the owner's post-custody boundary; it never reenters selection or data custody. */
export function installAdmission(deps: Guarding, input: {
  readonly key: PluginKey; readonly draft: PendingDraft; readonly access: ReviewAccess; readonly reviewDeadline: number
  readonly hostOpen: Effect.Effect<void, Failure | Error>
  /** Snapshot from the successful reviewed-plan read, checked after the authorization wait. */
  readonly current: () => boolean
}, accepting: boolean) {
  const expected = structuredClone({ key: input.key, draft: input.draft })
  return (facts: AdmissionFacts) => Effect.gen(function* () {
    const { draft, key } = expected, saved = facts.binding
    if (facts.key.area !== key.area || facts.key.plugin !== key.plugin || facts.installationId !== draft.installationId ||
      saved.operation !== draft.binding.operation || saved.action !== draft.binding.action || saved.choice !== draft.binding.choice ||
      !sameRequester(saved.by, draft.binding.by) || selectionFactBytes(facts.request) !== selectionFactBytes(draft.request)) {return yield* refuse(deps, "revision-changed")}
    yield* input.hostOpen
    yield* requireManage(deps, key.area, saved.by)
    yield* input.hostOpen
    if (accepting && (!input.access.current() || (yield* Clock.currentTimeMillis) >= input.reviewDeadline)) {return yield* refuse(deps, "stale-review")}
    if (!input.current()) {return yield* refuse(deps, "revision-changed")}
  })
}
