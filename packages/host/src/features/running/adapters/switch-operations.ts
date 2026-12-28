import { Clock, Context, Effect, Fiber, Option } from "effect"
import type { PublicationRequest, PublicationResult, UpdateHandle, UpdateRuntime, UpdateSnapshot } from "live-module-updates"
import type { Build } from "../application/ports/instance.ts"
import type { RuntimeChange, SwitchReport } from "../application/ports/live.ts"
import type { SelectionAuthority } from "./authority.ts"
import type { Args } from "./invocation.ts"
import { isDeepStrictEqual } from "node:util"
import type { UpdateCustody } from "./update-custody.ts"

interface Operation {
  readonly change: RuntimeChange
  readonly handle: UpdateHandle
  adoption: SwitchReport["adoption"]
  reconciling?: Promise<SwitchReport>
  adopting?: Promise<void>
  fencePending?: boolean
  fencing?: Promise<void>
  fenced?: Exclude<PublicationResult, { readonly status: "unknown" }>
}

/** A retained canonical rejection remains pending even after native preparation settles. */
const publicationPending = (owned: Operation, publication: { readonly status: string }, snapshot: UpdateSnapshot): boolean =>
  owned.fencePending === true || publication.status === "unknown" || (publication.status === "not-requested" && !snapshot.settled)

function report(state: State, operation: string, owned: Operation): SwitchReport {
  const snapshot = owned.handle.inspect()
  const publication = owned.fenced?.status === "committed" ? { status: "committed" as const, receipt: owned.fenced }
    : owned.fenced?.status === "rejected" ? { status: "rejected" as const, receipt: owned.fenced }
      : owned.fenced ?? snapshot.publication
  const pending = publicationPending(owned, publication, snapshot)
  const publicationStatus: SwitchReport["publication"] = publication.status === "unknown" ? "pending" : publication.status
  const reason = publication.status === "refused" ? publication.reason
    : publication.status === "rejected" ? publication.receipt.reason
      : snapshot.preparation.status === "failed" ? "preparation-failed" : undefined
  const lifetimes = [snapshot.candidateLifetime, snapshot.predecessorLifetime].filter(one => one !== undefined)
  const degraded = lifetimes.some(one => one.cleanup.latest.status === "failed" ||
    (one.cleanup.latest.status === "settled" && !one.cleanup.latest.report.complete))
  const holds = [...snapshot.holds, ...(owned.fencePending === true ? ["authority"] : [])]
  return Object.freeze({ operation, publication: pending ? "pending" : publicationStatus,
    ...(reason === undefined ? {} : { reason }), adoption: owned.adoption === "matched" && (state.custody.closed() || !state.authority.matches(owned.change.next)) ? "superseded" : owned.adoption,
    cleanup: degraded ? "degraded" : holds.length > 0 ? "pending" : "complete", holds })
}

interface Options {
  readonly custody: UpdateCustody
  readonly runtime: UpdateRuntime<Args, unknown>
  readonly authority: SelectionAuthority
  readonly context: Context.Context<never>
  readonly candidates: Map<string, { readonly build: Build; readonly activate: () => void }>
}
interface Acquisition {
  readonly change: RuntimeChange
  result: Promise<SwitchReport>
  active: boolean
  starting: boolean
  retryable: boolean
  refusal?: string
  fencing?: Promise<SwitchReport | undefined>
}
interface State extends Options {
  readonly operations: Map<string, Operation>
  readonly history: Map<string, SwitchReport>
  readonly acquisitions: Map<string, Acquisition>
  readonly run: <A, E>(effect: Effect.Effect<A, E>) => Promise<A>
}

const adoption = (state: State, owned: Operation): Promise<void> => {
  if (owned.adopting !== undefined) { return owned.adopting }
  if (state.custody.closed()) { owned.adoption = "superseded"; return Promise.resolve() }
  owned.adopting = state.custody.own(owned.handle.attemptId, "adoption", async () => {
    try {
      await state.authority.observe()
      const current = () => !state.custody.closed() && state.authority.matches(owned.change.next)
      if (!current()) { owned.adoption = "superseded"; return }
      owned.adoption = "pending"
      const acknowledged = await state.run(owned.change.adopt(state.authority.selected(), { signal: state.custody.signal, current }))
      await state.authority.observe()
      // No await between matching the actual acknowledgement and reopening this generation.
      if (acknowledged.installationId !== owned.change.next.installationId || acknowledged.generationId !== owned.change.next.generationId ||
        acknowledged.headRevision !== owned.change.next.headRevision || !current() || !state.authority.adopt(owned.change.next)) {
        owned.adoption = "superseded"
        return
      }
      owned.change.activate()
      owned.adoption = "matched"
    } catch { owned.adoption = state.custody.closed() ? "superseded" : "degraded" }
  }).finally(() => { delete owned.adopting })
  return owned.adopting
}
const observed = async (state: State, owned: Operation, snapshot: UpdateSnapshot) => {
  if (owned.fenced?.status === "rejected") { owned.adoption = "not-requested"; return }
  if (snapshot.publication.status === "committed" && owned.adoption !== "matched" && owned.adoption !== "superseded") { await adoption(state, owned) }
  else if (snapshot.settled && snapshot.publication.status === "not-requested") {
    const request = owned.change.slot.pending?.request
    if (request?.expectedHead !== undefined) {
      const expectedHead = request.expectedHead
      owned.fencePending = true
      if (owned.fencing === undefined) { owned.fencing = state.custody.own(owned.handle.attemptId, "rejection", async () => {
        const result = await state.authority.reject({ ...request, expectedHead }, "preparation-failed")
        if (result.status !== "unknown") { owned.fenced = result; owned.fencePending = false }
      }).finally(() => { delete owned.fencing }) }
      await owned.fencing
    }
    owned.adoption = "not-requested"
  } else if (snapshot.settled && snapshot.publication.status !== "committed" && snapshot.publication.status !== "unknown") { owned.adoption = "not-requested" }
}
const reconcile = (state: State, operation: string) => Effect.promise(async () => {
  const owned = state.operations.get(operation)
  if (owned === undefined) {
    const acquisition = state.acquisitions.get(operation)
    if (acquisition?.refusal !== undefined && state.history.get(operation)?.publication === "pending" && !state.custody.closed()) {
      if (acquisition.fencing !== undefined) { return acquisition.fencing }
      acquisition.fencing = (async () => {
      const request = acquisition.change.slot.pending?.request
      if (request?.expectedHead !== undefined) {
        const expectedHead = request.expectedHead
        const reason = acquisition.refusal!
        const result = await state.custody.own(operation, "rejection", () => state.authority.reject({ ...request, expectedHead }, reason))
        if (result.status !== "unknown") { state.history.set(operation, { operation, publication: result.status,
          ...(result.status === "committed" ? {} : { reason: result.reason }), adoption: "not-requested", cleanup: "complete", holds: [] }) }
      }
      return state.history.get(operation)
      })().finally(() => { delete acquisition.fencing })
      return acquisition.fencing
    }
    if (acquisition?.retryable === true && !acquisition.active && !state.custody.closed()) { acquire(state, operation, acquisition) }
    return acquisition === undefined ? state.history.get(operation) : await acquisition.result
  }
  if (state.custody.closed()) { return report(state, operation, owned) }
  if (owned.reconciling !== undefined) { return owned.reconciling }
  owned.reconciling = state.custody.own(operation, "reconciliation", async () => {
    await observed(state, owned, await owned.handle.reconcile())
    return report(state, operation, owned)
  }).finally(() => { delete owned.reconciling })
  return owned.reconciling
})
const supervise = (state: State, operation: string) => {
  void state.custody.own(operation, "supervisor", () => {
  const fiber = Effect.runForkWith(state.context)(Effect.gen(function* () {
    let delay = 100
    for (;;) {
      yield* Effect.sleep(delay)
      if (state.custody.closed()) { return }
      yield* reconcile(state, operation)
      const owned = state.operations.get(operation)
      const status = owned === undefined ? state.history.get(operation) ?? pendingReport(operation) : report(state, operation, owned)
      if (status.publication !== "pending" && status.adoption !== "pending" && status.adoption !== "degraded" && !status.holds.includes("authority")) { return }
      delay = Math.min(delay * 2, 5000)
    }
  }))
  state.custody.onClose(() => { Effect.runForkWith(state.context)(Fiber.interrupt(fiber)) })
  return state.run(Fiber.await(fiber))
  }).catch(() => {})
}
const rejectBeforeStart = (state: State, change: RuntimeChange, request: PublicationRequest, reason: string) => Effect.gen(function* () {
  const operation = change.slot.pending!.binding.operation
  const acquisition = state.acquisitions.get(operation)
  if (acquisition !== undefined) { acquisition.refusal = reason }
  const result = yield* Effect.promise(() => state.authority.reject(request, reason))
  const status: SwitchReport = { operation, publication: result.status === "unknown" ? "pending" : result.status,
    reason: result.status === "refused" || result.status === "rejected" ? result.reason : reason,
    adoption: result.status === "committed" ? "pending" : "not-requested",
    cleanup: result.status === "unknown" || result.status === "committed" ? "pending" : "complete",
    holds: result.status === "unknown" ? ["authority"] : [] }
  state.history.set(operation, status)
  return status
})
const begin = (state: State, change: RuntimeChange): Effect.Effect<SwitchReport> => Effect.gen(function* () {
  const pending = change.slot.pending
  if (pending === undefined) { throw new TypeError("Live update requires a durable reservation") }
  const operation = pending.binding.operation
  let owned = state.operations.get(operation)
  if (owned !== undefined && (!isDeepStrictEqual(owned.change.slot.pending?.request, pending.request) ||
    !isDeepStrictEqual(owned.change.slot.pending?.binding, pending.binding))) {
    return { operation, publication: "refused", reason: "attempt-payload-mismatch", adoption: "not-requested", cleanup: "complete", holds: [] }
  }
  if (owned === undefined) {
    if (pending.request.expectedHead === undefined) { throw new TypeError("Running update requires an expected head") }
    const request = { ...pending.request, expectedHead: pending.request.expectedHead }
    const original = yield* Effect.promise(() => state.authority.lookup(request, pending))
    if (original.status === "mismatch") { return { operation, publication: "refused", reason: "attempt-payload-mismatch", adoption: "not-requested", cleanup: "complete", holds: [] } }
    if (original.status === "known") {
      const receipt = original.receipt
      const result: SwitchReport = { operation, publication: receipt.status,
        ...(receipt.status === "rejected" ? { reason: receipt.reason } : {}),
        adoption: receipt.status === "rejected" ? "not-requested" : state.authority.matches(change.next) ? "pending" : "superseded",
        cleanup: "pending", holds: ["previous-runtime-not-observed"] }
      state.history.set(operation, result)
      return result
    }
    if (state.custody.closed() || !state.authority.matches(change.current)) {
      return yield* rejectBeforeStart(state, change, request, state.custody.closed() ? "runtime-closed" : "stale-intent")
    }
    state.authority.stage({ slot: change.slot, next: change.next, admit: change.admit })
    state.candidates.set(pending.request.attemptId, { build: change.build, activate: change.activate })
    const acquisition = state.acquisitions.get(operation)
    if (acquisition !== undefined) { acquisition.starting = true }
    const started = state.runtime.startUpdate({ attemptId: pending.request.attemptId, candidate: pending.request.candidate })
    if (started.status === "refused") { return yield* rejectBeforeStart(state, change, request, started.reason) }
    owned = { change, handle: started.handle, adoption: "pending" }
    state.operations.set(operation, owned)
    const captured = owned
    const observe = () => state.custody.closed() ? Promise.resolve() : state.custody.own(operation, "observation", () => observed(state, captured, captured.handle.inspect()))
    void owned.handle.firstPublication.then(observe).catch(() => {})
    void owned.handle.completion.then(observe).catch(() => {})
  }
  const retained = owned
  const remaining = Math.max(0, change.deadline - (yield* Clock.currentTimeMillis))
  const first = yield* Effect.promise(() => retained.handle.firstPublication).pipe(Effect.timeoutOption(remaining))
  if (Option.isSome(first)) {
    const left = Math.max(0, change.deadline - (yield* Clock.currentTimeMillis))
    yield* Effect.promise(() => observed(state, retained, retained.handle.inspect())).pipe(Effect.timeoutOption(left))
  }
  return report(state, operation, retained)
})
const pendingReport = (operation: string): SwitchReport => ({ operation, publication: "pending", adoption: "pending", cleanup: "pending", holds: ["authority"] })
const acquire = (state: State, operation: string, acquisition: Acquisition): void => {
  acquisition.active = true
  acquisition.retryable = false
  acquisition.result = state.custody.own(operation, "acquisition", () => state.run(begin(state, acquisition.change))).then(result => {
    if (!state.operations.has(operation) && !state.history.has(operation) && result.publication !== "pending") { state.history.set(operation, result) }
    return result
  }).catch(() => {
    acquisition.retryable = !acquisition.starting
    return pendingReport(operation)
  }).finally(() => { acquisition.active = false })
}
const intentOf = (change: RuntimeChange) => {
  const { revision: _revision, generationSequence: _sequence, pending: _pending, receipts: _receipts, ...selection } = change.next
  const pending = change.slot.pending
  return { request: pending?.request, payload: pending?.payload, binding: pending?.binding, installationId: pending?.installationId, selection }
}
const update = (state: State, change: RuntimeChange): Effect.Effect<SwitchReport> => Effect.gen(function* () {
  const operation = change.slot.pending?.binding.operation
  if (operation === undefined) { throw new TypeError("Live update requires a durable operation") }
  if (!isDeepStrictEqual(intentOf(change).selection, change.slot.pending?.selection)) {
    return { operation, publication: "refused", reason: "attempt-payload-mismatch", adoption: "not-requested", cleanup: "complete", holds: [] }
  }
  let acquisition = state.acquisitions.get(operation)
  if (acquisition !== undefined && !isDeepStrictEqual(intentOf(acquisition.change), intentOf(change))) {
    return { operation, publication: "refused", reason: "attempt-payload-mismatch", adoption: "not-requested", cleanup: "complete", holds: [] }
  }
  if (acquisition === undefined) {
    if (state.custody.closed()) { return { operation, publication: "refused", reason: "closed", adoption: "not-requested", cleanup: "complete", holds: [] } }
    if (state.acquisitions.size >= 1000) { return { operation, publication: "refused", reason: "attempt-capacity", adoption: "not-requested", cleanup: "complete", holds: [] } }
    acquisition = { change: { ...change, slot: structuredClone(change.slot), next: structuredClone(change.next), current: structuredClone(change.current) },
      result: Promise.resolve(pendingReport(operation)), active: false, retryable: false, starting: false }
    state.acquisitions.set(operation, acquisition)
    // Custody is retained before any authority lookup or late handle acquisition can suspend.
    acquire(state, operation, acquisition)
    supervise(state, operation)
  }
  const owned = state.operations.get(operation)
  if (owned !== undefined) { return report(state, operation, owned) }
  const historical = state.history.get(operation)
  if (historical !== undefined) { return historical }
  if (acquisition.retryable && !acquisition.active && !state.custody.closed()) { acquire(state, operation, acquisition) }
  const retained = acquisition
  const left = Math.max(0, change.deadline - (yield* Clock.currentTimeMillis))
  const answer = yield* Effect.promise(() => retained.result).pipe(Effect.timeoutOption(left))
  const latest = state.operations.get(operation)
  return latest !== undefined ? report(state, operation, latest) : state.history.get(operation) ?? (Option.isSome(answer) ? answer.value : pendingReport(operation))
})
/** Supervision only consults each original LMU handle. It never starts a replacement attempt. */
export function switchOperations(options: Options) {
  const state: State = { ...options, operations: new Map(), history: new Map(), acquisitions: new Map(), run: Effect.runPromiseWith(options.context) }
  return {
    // Before a native handle exists, this original acquisition journal is the admission fence.
    // Canonical head/revision still comes only from the actual authority observation.
    admissionHeld: () => [...state.acquisitions.keys()].some(operation => !state.operations.has(operation) &&
      (state.history.get(operation)?.publication ?? "pending") === "pending"),
    update: (change: RuntimeChange) => update(state, change),
    inspect: (operation: string) => {
      const owned = state.operations.get(operation)
      return owned === undefined ? state.history.get(operation) ?? (state.acquisitions.has(operation) ? pendingReport(operation) : undefined) : report(state, operation, owned)
    },
    reconcile: (operation: string) => reconcile(state, operation),
    holds: () => [...state.acquisitions.keys()].flatMap(operation => {
      const owned = state.operations.get(operation)
      const status = owned === undefined ? state.history.get(operation) ?? pendingReport(operation) : report(state, operation, owned)
      return status.publication === "pending" || status.adoption === "pending" || status.adoption === "degraded" || status.holds.includes("authority")
        ? [{ operation, phase: owned === undefined ? "acquisition" : "adoption" }] : []
    }),
  }
}
