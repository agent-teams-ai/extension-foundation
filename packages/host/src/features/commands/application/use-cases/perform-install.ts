import { Clock, Effect } from "effect"
import type { Item } from "../ports/permissions.ts"
import type { AdmissionFacts } from "../ports/records.ts"
import type { AreaState } from "../records/area-state.ts"
import type { InstallInput } from "../records/install-attempt.ts"
import { installDraft } from "../records/install-draft.ts"
import { refuse } from "../records/guard.ts"
import { reuseChoice } from "../records/reuse.ts"
import { reviewBytes } from "../records/version-decision.ts"
import { installAdmission } from "./admit-install.ts"
import { publishInstall } from "./publish-install.ts"
import { reserveOriginal } from "./reserve-original.ts"
import type { Submitting } from "./submit-install.ts"

export function performInstall<P, R, E, Permission extends Item>(deps: Submitting<P, R, E, Permission>, state: AreaState,
  input: InstallInput<Permission>) {
  return Effect.gen(function* () {
    const { slot, preview } = input, key = slot.key
    if (key.area !== state.area || key.plugin !== preview.manifest.id ||
      input.bindingChoice !== (input.data.kind === "fresh" ? "fresh" : reuseChoice(input.data.archive))) {return yield* refuse(deps, "review-mismatch")}
    yield* input.hostOpen
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    const draft = installDraft(input, yield* Clock.currentTimeMillis)
    const admission = { key, draft, access: input.access, reviewDeadline: input.reviewDeadline, hostOpen: input.hostOpen, current: input.current }
    const admit = (accepting: boolean) => (owner: AdmissionFacts) => Effect.gen(function* () {
      if (input.data.kind === "reuse") {
        const archived = yield* deps.archive.get(key)
        if (archived === undefined || archived.deleting !== undefined || reviewBytes(archived) !== reviewBytes(input.data.archive)) {return yield* refuse(deps, "revision-changed")}
      }
      yield* installAdmission(deps, admission, accepting)(owner)
    })
    const reserved = yield* reserveOriginal(deps.selection, state.recovery, { slot, draft, submission: input.accepted, unavailable: deps.failures.refused("plugin-busy") }, admit(true))
    const proof = reserved.pending ?? reserved.receipts.find(one => one.binding.operation === input.operation)
    if (proof === undefined) {return yield* refuse(deps, "revision-changed")}
    input.accepted.record(proof)
    if ("status" in proof) {return}
    yield* publishInstall(deps, state, { input, reservation: reserved,
      progress: { phase: "preparation", reason: "revision-changed", targetMayExist: false } }, admit(false))
  })
}
