import { updatePreview } from "./update-preview.ts"
import { reusePreview } from "./reuse-preview.ts"
import type { VersionPlanning } from "../ports/version-planning.ts"
import { installationDecision, reviewBytes, versionDecision } from "../records/version-decision.ts"
import type { ReviewAccess } from "../records/review-access.ts"
import { Clock, Effect } from "effect"
import type { Guarding } from "../records/guard.ts"
import { refuse, requireManage } from "../records/guard.ts"
import type { AreaState } from "../records/area-state.ts"
import type { InstallationSlot, Selection, Subject } from "../ports/records.ts"
import type { Archive } from "../ports/updates.ts"
import type { Item, Names, Summary } from "../ports/permissions.ts"
import { previewPackage } from "./preview-package.ts"
import type { Sources } from "../ports/preview.ts"

export interface Reviewing<Entry extends Item> extends Guarding {
  readonly versionPreparation: VersionPlanning
  readonly sources: Sources; readonly selection: Selection; readonly archive: Archive
  readonly newActivity: () => string
  readonly nextGeneration: (slot: InstallationSlot) => string | undefined
  readonly neighbours: { readonly names: Names; readonly summary: Summary<Entry> }
}

const reviewPlan = <Entry extends Item>(deps: Reviewing<Entry>, state: AreaState,
  input: { readonly slot: InstallationSlot; readonly archived: Effect.Success<ReturnType<Archive["get"]>>; readonly preview: Effect.Success<ReturnType<typeof previewPackage<Entry>>> }) => Effect.gen(function* () {
  const { slot, archived, preview } = input, current = slot.installation
  if (current !== undefined && archived !== undefined && archived.installationId !== current.installationId) {return yield* refuse(deps, "cleanup-pending")}
  const update = current === undefined ? undefined : yield* updatePreview(deps, state.area, current, preview)
  const reuse = current !== undefined || archived === undefined ? undefined : yield* reusePreview(deps, state.area, archived, preview)
  const display = { ...preview, ...(update === undefined ? {} : { update }), ...(reuse === undefined ? {} : { reuse }) }
  const action = current === undefined ? "install" as const : "update" as const
  const choices = current !== undefined ? ["update"] as const : reuse === undefined ? ["fresh"] as const : ["reuse"] as const
  return { current, update, reuse, display, action, choices }
})

const installReviewFacts = <Entry extends Item>(deps: Reviewing<Entry>, state: AreaState, input: {
  readonly slot: InstallationSlot; readonly plan: Effect.Success<ReturnType<typeof reviewPlan<Entry>>>
  readonly archived: Effect.Success<ReturnType<Archive["get"]>>; readonly preview: Effect.Success<ReturnType<typeof previewPackage<Entry>>>; readonly generationId: string
}) => {
  const { slot, plan: { display, current, update, reuse }, archived, preview, generationId } = input
  return { source: preview.source, digest: preview.digest, condition: slot.condition,
    basis: slot.basis, display: versionDecision(display), choices: reviewBytes(state.choices),
    installationId: current?.installationId ?? deps.newActivity(), data: current !== undefined && update?.data.set === "same" ? current.data : deps.newActivity(),
    headRevision: deps.newActivity(), generationId, ...(current === undefined ? {} : { current: installationDecision(current) }),
    ...(reuse === undefined ? {} : { archive: reviewBytes(archived) }) }
}

/** The page receives a reference, never editable publication facts. */
export function reviewInstall<Entry extends Item>(deps: Reviewing<Entry>, state: AreaState,
  input: { readonly source: string; readonly by: Subject; readonly access: ReviewAccess }) {
  return Effect.gen(function* () {
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    yield* requireManage(deps, state.area, input.by)
    const active = state.active, choicesSnapshot = reviewBytes(state.choices)
    const { names, summary } = deps.neighbours
    const preview = yield* previewPackage(deps.sources, { state, names, summary }, input.source)
    const key = { area: state.area, plugin: preview.manifest.id }
    const slot = yield* deps.selection.observe(key)
    const archived = yield* deps.archive.get(key)
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    yield* requireManage(deps, state.area, input.by)
    if (slot.pending !== undefined) {return yield* refuse(deps, "change-pending")}
    if (archived?.deleting !== undefined) {return yield* refuse(deps, "deletion-in-progress")}
    const plan = yield* reviewPlan(deps, state, { slot, archived, preview })
    const { current, reuse, display, action, choices } = plan
    const generationId = deps.nextGeneration(slot)
    if (generationId === undefined) {return yield* refuse(deps, "capacity")}
    const now = yield* Clock.currentTimeMillis
    if (current === undefined && archived?.expiresAt !== undefined && archived.expiresAt <= now) {return yield* refuse(deps, "kept-data-expired")}
    const facts = installReviewFacts(deps, state, { slot, plan, archived, preview, generationId })
    yield* requireManage(deps, state.area, input.by)
    if (!input.access.current()) {return yield* refuse(deps, "stale-review")}
    if (state.active !== active || reviewBytes(state.choices) !== choicesSnapshot) {return yield* refuse(deps, "revision-changed")}
    const expiresAt = reuse === undefined || archived?.expiresAt === undefined ? now + 300_000 : Math.min(now + 300_000, archived.expiresAt)
    const reference = state.reviews.issue({ ...key, ...(input.access.connection === undefined ? {} : { connection: input.access.connection }), by: input.by, action, facts, choices }, now, expiresAt)
    if ("ok" in reference) {return yield* refuse(deps, reference.code)}
    return { ...display, ...reference, choices }
  })
}
