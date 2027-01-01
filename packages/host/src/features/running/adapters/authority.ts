import { isDeepStrictEqual } from "node:util"
import { Context, Effect } from "effect"
import type { AuthoritySnapshot, PublicationReceipt, PublicationRequest, PublicationResult, ReceiptLookup, UpdateAuthority } from "live-module-updates"
import type { Installation, PendingSwitch, SwitchReceipt } from "../application/ports/instance.ts"
import type { InstallationSlot } from "../application/ports/live.ts"
import type { AdmissionFacts, SelectionStore } from "../application/ports/selection-store.ts"

const same = isDeepStrictEqual
const headOf = (value: Installation) => Object.freeze({ generationId: value.generationId, revision: value.headRevision })
const identity = (value: Installation) => `${value.installationId}\u0000${value.generationId}\u0000${value.headRevision}`

/** Only a closed, exactly matching durable receipt can be translated to a native outcome. */
function receiptOf(value: SwitchReceipt, request: PublicationRequest): PublicationReceipt | undefined {
  if (!same(value.request, request) || value.previousHead === undefined) { return undefined }
  if (value.status === "rejected") { return Object.freeze({ status: "rejected", request, previousHead: value.previousHead, reason: value.reason }) }
  return value.head === undefined ? undefined : Object.freeze({ status: "committed", request, previousHead: value.previousHead, head: value.head })
}

export interface StagedSelection {
  readonly slot: InstallationSlot
  readonly next: Installation
  readonly admit: (facts: AdmissionFacts) => Effect.Effect<void, unknown>
}
interface OwnedStage extends StagedSelection {
  refusal?: string
  failure?: unknown
  rejecting?: Promise<PublicationResult>
}

interface State {
  readonly domainId: string
  readonly initial: Installation
  readonly installations: SelectionStore
  readonly run: <A, E>(effect: Effect.Effect<A, E>) => Promise<A>
  readonly staged: Map<string, OwnedStage>
  projection: AuthoritySnapshot
  selected: Installation
  revision: number
  pending: boolean
  unknown: boolean
  adopted: string
  available: boolean
}

const project = (state: State, slot: InstallationSlot): void => {
  if (slot.revision < state.revision) { return }
  state.revision = slot.revision
  state.pending = slot.pending !== undefined
  state.available = slot.installation !== undefined && slot.installation.enabled && slot.installation.installationId === state.initial.installationId
  if (slot.installation !== undefined) {
    state.selected = slot.installation
    state.projection = Object.freeze({ domainId: state.domainId, head: headOf(state.selected), basis: slot.basis })
  }
}
const observe = async (state: State): Promise<InstallationSlot> => {
  const slot = await state.run(state.installations.observe(state.initial.key))
  project(state, slot)
  return slot
}
const lookup = async (state: State, request: PublicationRequest): Promise<ReceiptLookup> => {
  const slot = await observe(state)
  const original = slot.receipts.find(one => one.request.attemptId === request.attemptId)
  const receipt = original === undefined ? undefined : receiptOf(original, request)
  if (receipt !== undefined) { state.unknown = false }
  const stage = state.staged.get(request.attemptId)
  if (receipt === undefined && stage?.refusal !== undefined) {
    const fenced = await fenceAdmission(state, request, stage)
    if (fenced.status === "committed" || fenced.status === "rejected") { return { status: "known", receipt: fenced } }
  }
  return receipt === undefined ? { status: "unknown" } : { status: "known", receipt }
}
const lookupOwned = async (state: State, request: PublicationRequest, expected: PendingSwitch): Promise<ReceiptLookup | { readonly status: "mismatch" }> => {
  const slot = await observe(state)
  const original = slot.receipts.find(one => one.request.attemptId === request.attemptId)
  if (original === undefined) {
    const pending = slot.pending
    if (pending?.request.attemptId === request.attemptId && (pending.payload !== expected.payload ||
      pending.installationId !== expected.installationId || !same(pending.binding, expected.binding) ||
      !same(pending.request, request) || !same(pending.selection, expected.selection))) { return { status: "mismatch" } }
    return { status: "unknown" }
  }
  if (original.payload !== expected.payload || original.installationId !== expected.installationId ||
    !same(original.binding, expected.binding) || !same(original.request, request)) { return { status: "mismatch" } }
  const receipt = receiptOf(original, request)
  if (receipt !== undefined) { state.unknown = false }
  return receipt === undefined ? { status: "unknown" } : { status: "known", receipt }
}
const reject = async (state: State, request: PublicationRequest, reason: string): Promise<PublicationResult> => {
  state.unknown = true
  try {
    const slot = await observe(state)
    const known = slot.receipts.find(one => one.request.attemptId === request.attemptId)
    if (known !== undefined) {
      const receipt = receiptOf(known, request)
      state.unknown = false
      return receipt ?? { status: "refused", request, reason: "attempt-payload-mismatch" }
    }
    if (slot.pending === undefined || !same(slot.pending.request, request)) { return { status: "unknown" } }
    const receipt: SwitchReceipt = { status: "rejected", binding: slot.pending.binding, payload: slot.pending.payload,
      installationId: slot.pending.installationId, request, previousHead: request.expectedHead, reason }
    const saved = await state.run(state.installations.complete(slot, { receipt }))
    project(state, saved)
    state.unknown = false
    return { status: "rejected", request, previousHead: request.expectedHead, reason }
  } catch { return { status: "unknown" } }
}

const refusalCode = (error: unknown): string => {
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined
  return typeof code === "string" && ["not-allowed", "revision-changed", "stale-review", "authorization-unavailable"].includes(code)
    ? code : "change-refused"
}
const fenceAdmission = (state: State, request: PublicationRequest, stage: OwnedStage): Promise<PublicationResult> => {
  if (stage.rejecting !== undefined) { return stage.rejecting }
  stage.rejecting = Promise.resolve().then(() => reject(state, request, stage.refusal ?? "change-refused")).finally(() => { delete stage.rejecting })
  return stage.rejecting
}
const completeBusiness = async (state: State, slot: InstallationSlot, receipt: SwitchReceipt,
  stage: OwnedStage): Promise<InstallationSlot | null> => {
  const hook = (facts: AdmissionFacts) => Effect.suspend(() => stage.admit(facts)).pipe(Effect.catch(error => {
    stage.failure = error
    stage.refusal = refusalCode(error)
    return Effect.fail(error)
  }))
  return state.run(state.installations.completeAdmitted(slot, { receipt, installation: stage.next }, hook).pipe(Effect.catch(error => {
    const kind = state.installations.failureKind(error)
    if (kind !== undefined) {
      stage.failure = error
      stage.refusal = kind === "admission-denied" ? "authorization-unavailable" : "revision-changed"
    }
    return Effect.succeed(null)
  })))
}

const admissionRefused = (stage: OwnedStage): boolean => stage.refusal !== undefined

const publish = async (state: State, request: PublicationRequest): Promise<PublicationResult> => {
  // Close affected admission before the first storage await. A missing answer cannot reopen it.
  state.unknown = true
  const slot = await observe(state)
  const original = slot.receipts.find(one => one.request.attemptId === request.attemptId)
  if (original !== undefined) {
    const receipt = receiptOf(original, request)
    state.unknown = false
    return receipt ?? { status: "refused", request, reason: "attempt-payload-mismatch" }
  }
  const stage = state.staged.get(request.attemptId)
  if (stage === undefined || !same(stage.slot.pending?.request, request)) {
    state.unknown = false
    return { status: "refused", request, reason: "unstaged-request" }
  }
  if (slot.pending === undefined || !same(slot.pending.request, request)) { return { status: "unknown" } }
  if (stage.refusal !== undefined) { return fenceAdmission(state, request, stage) }
  const stale = slot.basis !== request.basis || !same(headOf(slot.installation ?? state.initial), request.expectedHead)
  if (stale) { return reject(state, request, "stale-intent") }
  const common = { binding: slot.pending.binding, payload: slot.pending.payload, installationId: slot.pending.installationId, request, previousHead: request.expectedHead }
  const receipt: SwitchReceipt = { ...common, status: "committed", head: headOf(stage.next) }
  try {
    const saved = await completeBusiness(state, slot, receipt, stage)
    if (saved === null) { return admissionRefused(stage) ? fenceAdmission(state, request, stage) : { status: "unknown" } }
    // Synchronous projection, before returning the native result or admitting the new generation.
    project(state, saved)
    const native = receiptOf(receipt, request)
    if (native === undefined) { throw new TypeError("Invalid native publication receipt") }
    state.unknown = false
    return native
  } catch {
    // This includes a lost successful reply. Only exact receipt recovery can settle it.
    return { status: "unknown" }
  }
}
const stageSelection = (state: State, value: StagedSelection): void => {
  const reservation = value.slot.pending
  const { revision: _revision, pending: _pending, receipts: _receipts, generationSequence: _sequence, ...proposal } = value.next
  if (reservation === undefined || reservation.installationId !== state.initial.installationId ||
    reservation.request.domainId !== state.domainId || reservation.request.candidate.generationId !== value.next.generationId ||
    reservation.request.candidate.closureId !== value.next.digest || !same(reservation.request.expectedHead, state.projection.head) ||
    !same(reservation.selection, proposal)) { throw new TypeError("Staged selection must match the reserved native request") }
  const previous = state.staged.get(reservation.request.attemptId)
  if (previous !== undefined && !same(previous.slot.pending, reservation)) { throw new TypeError("Attempt payload changed") }
  state.staged.set(reservation.request.attemptId, { slot: structuredClone(value.slot), next: structuredClone(value.next), admit: value.admit })
  project(state, value.slot)
}

/** EF's installation slot is the sole durable authority. LMU owns native generation admission. */
export function selectionAuthority(options: {
  readonly domainId: string; readonly initial: Installation; readonly installations: SelectionStore
  readonly context: Context.Context<never>
}) {
  const { domainId, initial, installations, context } = options
  const state: State = { domainId, initial, installations, run: Effect.runPromiseWith(context), staged: new Map(),
    projection: Object.freeze({ domainId, head: headOf(initial), basis: initial.basis }), selected: initial,
    revision: initial.revision, pending: initial.pending !== undefined, unknown: false, adopted: identity(initial), available: true }
  const authority: UpdateAuthority = Object.freeze({
    read: () => Object.freeze({ ...state.projection, head: Object.freeze({ ...state.projection.head }) }),
    publish: (request: PublicationRequest) => publish(state, request), lookup: (request: PublicationRequest) => lookup(state, request),
  })
  return Object.freeze({ authority,
    // Internal adapter handoff for a confirmed observation of the same canonical owner.
    synchronize: (slot: InstallationSlot) => { project(state, slot) },
    lookup: (request: PublicationRequest, expected: PendingSwitch) => lookupOwned(state, request, expected),
    reject: (request: PublicationRequest, reason: string) => reject(state, request, reason),
    observe: () => observe(state), selected: () => state.selected,
    blocked: () => !state.available || state.pending || state.unknown || state.adopted !== identity(state.selected),
    matches: (value: Installation) => state.available && identity(value) === identity(state.selected),
    adopt: (value: Installation) => {
      if (!state.available || !value.enabled || identity(value) !== identity(state.selected)) { return false }
      state.adopted = identity(value)
      return true
    },
    stage: (value: StagedSelection) => { stageSelection(state, value) },
  })
}
export type SelectionAuthority = ReturnType<typeof selectionAuthority>
