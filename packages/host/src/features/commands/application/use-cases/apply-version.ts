import { jsonRoundtrip } from "../records/json-roundtrip.ts"
import { canonicalJson } from "@extension-foundation/core"
import { Clock, Effect } from "effect"
import type { Installation, InstallationSlot, PendingSwitch, SelectionProposal, SwitchReceipt } from "../ports/records.ts"
import type { VersionApplicationInput, VersionApplicationPorts, VersionOutcome, VersionProgress } from "../ports/version-application.ts"
import type { AreaState } from "../records/area-state.ts"
import { versionSourceMatches, versionCandidateMatches } from "../records/version-basis.ts"
import { selectionFactBytes } from "../records/selection-facts.ts"
import { openSource } from "../records/open-source.ts"
import { rejectInstall } from "./reject-install.ts"
import { adoptVersion } from "./adopt-version.ts"

const bytes = (value: unknown) => canonicalJson(jsonRoundtrip(value))
const pendingBytes = ({ stageClaimed: _claim, ...pending }: PendingSwitch) => bytes(pending)
const samePending = (fresh: InstallationSlot, accepted: InstallationSlot) => fresh.domainId === accepted.domainId &&
  fresh.basis === accepted.basis && fresh.pending !== undefined && accepted.pending !== undefined &&
  pendingBytes(fresh.pending) === pendingBytes(accepted.pending)
const exactReceipt = (receipt: SwitchReceipt, pending: PendingSwitch) => receipt.payload === pending.payload &&
  receipt.installationId === pending.installationId && selectionFactBytes(receipt.binding) === selectionFactBytes(pending.binding) &&
  selectionFactBytes(receipt.request) === selectionFactBytes(pending.request)
const freezeReport = (value: VersionOutcome): VersionOutcome => Object.freeze({ ...value, holds: Object.freeze([...value.holds]) })
const report = (operation: string, publication: VersionOutcome["publication"], reason?: string): VersionOutcome => freezeReport({
  operation, publication, ...(reason === undefined ? {} : { reason }), adoption: publication === "committed" || publication === "pending" ? "pending" : "not-requested",
  cleanup: publication === "pending" ? "pending" : "complete", holds: publication === "pending" ? ["authority"] : [],
})
const isTag = (failure: unknown, expected: string): boolean => {
  if (typeof failure !== "object" || failure === null || !("_tag" in failure)) { return false }
  const { _tag: tag } = failure
  return tag === expected
}
const safeRefusal = (failure: unknown): string => {
  if (typeof failure === "object" && failure !== null) {
    if (isTag(failure, "AdmissionDenied")) { return "authorization-unavailable" }
    if ("code" in failure && typeof failure.code === "string" &&
      ["not-allowed", "revision-changed", "stale-review", "authorization-unavailable"].includes(failure.code)) { return failure.code }
  }
  return "change-refused"
}


function createAttempt<P, R, E>(ports: VersionApplicationPorts<P, R, E>, state: AreaState, input: VersionApplicationInput, accepted: PendingSwitch) {
  const phase: { ownership: VersionProgress["ownership"]; targetMayExist: boolean; reason: string; stageAlreadyClaimed: boolean } = { ownership: "host", targetMayExist: false, reason: "revision-changed", stageAlreadyClaimed: false }
  const operation = accepted.binding.operation
  const physical = ports.neighbours.running.captureRetirement(input.current)
  const inactive = ports.neighbours.running.captureInactive(input.current)
  const active = () => input.isCurrent() && (input.mode === "live" ? physical?.current() === true : inactive?.current() === true)
  const check = Effect.gen(function* () {
    yield* input.hostOpen
    if (!active()) { return yield* Effect.fail(ports.failures.revision(input.current.key.plugin)) }
  })
  const lookup = () => ports.selection.outcome(input.current.key, operation).pipe(Effect.map(known =>
    known !== undefined && "status" in known && exactReceipt(known, accepted) ? known : undefined))
  const cleanup = (result: VersionOutcome): VersionOutcome => {
    if (result.publication !== "rejected" || !phase.targetMayExist || accepted.selection === undefined) { return result }
    const set = accepted.selection.data
    if (!state.cleanupDebts.some(one => one.operation === operation && one.set === set && one.phase === "data")) {
      state.cleanupDebts = [...state.cleanupDebts, { plugin: input.current.key.plugin, installationId: accepted.installationId,
        operation, set, phase: "data", code: "pending" }]
    }
    return { ...result, cleanup: "degraded", holds: [...new Set([...result.holds, "target-data"])] }
  }
  const reject = (reason: string) => Effect.gen(function* () {
    phase.ownership = "host"
    yield* rejectInstall(ports.technicalSelection, input.reservation, reason, ports.failures.revision(input.current.key.plugin))
    const known = yield* lookup()
    return known === undefined ? report(operation, "pending", reason) : cleanup(report(operation, known.status, known.status === "rejected" ? known.reason : undefined))
  }).pipe(Effect.catch(() => Effect.succeed(report(operation, "pending", reason))))
  const finish = (value: VersionOutcome): VersionProgress => Object.freeze({ ...freezeReport(value), ownership: phase.ownership })
  return { ports, state, input, accepted, operation, phase, inactive, check, lookup, cleanup, reject, finish }
}

type Attempt<P, R, E> = ReturnType<typeof createAttempt<P, R, E>>

function validateVersion<P, R, E>(attempt: Attempt<P, R, E>) {
  const { ports, state, input, accepted, inactive, check } = attempt
  return Effect.gen(function* () {
    yield* check
    const initial = yield* ports.selection.observe(input.current.key)
    yield* check
    const expectedHead = accepted.request.expectedHead
    if (!samePending(initial, input.reservation) || !versionSourceMatches(initial, input.current, accepted, expectedHead)) {
      return yield* Effect.fail(ports.failures.revision(input.current.key.plugin))
    }
    const selected = accepted.selection
    if (!versionCandidateMatches(selected, accepted, input, state)) {return yield* Effect.fail(ports.failures.revision(selected.key.plugin))}
    const preparation = input.preparation
    if (input.mode === "inactive" && (state.running.has(input.current.key.plugin) || inactive?.current() !== true)) {
      return yield* Effect.fail(ports.failures.revision(input.current.key.plugin))
    }
    if (preparation.kind === "same") {
      if (selected.data !== input.current.data) { return yield* Effect.fail(ports.failures.revision(selected.key.plugin)) }
    } else if (preparation.kind === "retained") {
      if (![input.current.previous, input.current.later].some(one => one?.data === selected.data && one.digest === selected.digest)) {
        return yield* Effect.fail(ports.failures.revision(selected.key.plugin))
      }
    } else {
      if (preparation.key.area !== state.area || preparation.key.plugin !== selected.key.plugin || preparation.to.set !== selected.data ||
        preparation.to.digest !== selected.digest || bytes(preparation.to.manifest) !== bytes(input.targetManifest) ||
        (preparation.kind !== "fresh" && (preparation.from.set !== input.current.data || preparation.from.digest !== input.current.digest))) {
        return yield* Effect.fail(ports.failures.revision(selected.key.plugin))
      }
    }
    return { initial, selected }
  })
}

function holdVersion<P, R, E>(attempt: Attempt<P, R, E>, initial: InstallationSlot, selected: SelectionProposal) {
  const { ports, input, phase, check } = attempt
  const preparation = input.preparation
  return Effect.gen(function* () {
    phase.reason = "cancelled"
    const left = input.deadline - (yield* Clock.currentTimeMillis)
    if (left <= 0) { return yield* Effect.fail(ports.failures.revision(selected.key.plugin)) }
    const copying = preparation.kind !== "same" && preparation.kind !== "retained"
    if (copying && initial.pending?.stageClaimed === true) {
      phase.stageAlreadyClaimed = true
      return yield* Effect.fail(ports.failures.revision(selected.key.plugin))
    }
    if (preparation.kind !== "same" && input.mode === "live") {
      phase.reason = "plugin-busy"
      yield* ports.neighbours.running.hold(input.current.key, Math.min(left, 10_000))
      yield* check
    }
    phase.reason = "revision-changed"
    yield* input.recheck()
    yield* check
    return copying
  })
}

function writeArtifacts<P, R, E>(attempt: Attempt<P, R, E>, selected: SelectionProposal) {
  const { ports, state, input, phase, check } = attempt
  return Effect.gen(function* () {
    phase.reason = "manifest-write-failed"
    yield* ports.archive.saveManifest(state.area, selected.digest, input.targetManifest)
    yield* check
    if (input.source !== undefined) {
      phase.reason = "artifact-read-failed"
      const opened = yield* openSource(ports.sources.packages, input.source.source)
      yield* check
      if (opened.digest !== input.source.digest || opened.digest !== selected.digest || bytes(opened.manifest) !== bytes(input.targetManifest)) {
        phase.reason = "revision-changed"
        return yield* Effect.fail(ports.failures.revision(selected.key.plugin))
      }
      phase.reason = "artifact-write-failed"
      yield* Effect.tryPromise({ try: () => ports.files.put(opened.digest, opened.files), catch: ports.failures.storage })
      yield* check
    }
  })
}

function stageVersion<P, R, E>(attempt: Attempt<P, R, E>, selected: SelectionProposal) {
  const { ports, input, phase, check } = attempt
  const preparation = input.preparation
  return Effect.gen(function* () {
    if (preparation.kind !== "same" && preparation.kind !== "retained") {
      phase.reason = "cancelled"
      if ((yield* Clock.currentTimeMillis) >= input.deadline) { return yield* Effect.fail(ports.failures.revision(selected.key.plugin)) }
      phase.reason = "staging-failed"
      phase.targetMayExist = true
      const staged = yield* ports.versionPreparation.prepare(preparation)
      yield* check
      if (staged.status !== "staged" || staged.set !== selected.data || staged.digest !== selected.digest) { return yield* Effect.fail(ports.failures.revision(selected.key.plugin)) }
    }
  })
}

function observePrepared<P, R, E>(attempt: Attempt<P, R, E>, copying: boolean, selected: SelectionProposal) {
  const { ports, input, phase, check } = attempt
  return Effect.gen(function* () {
    phase.reason = "revision-changed"
    // claimStage changes the physical condition. Never publish using the reserved pre-stage condition.
    const fresh = yield* ports.selection.observe(input.current.key)
    yield* check
    if (!samePending(fresh, input.reservation) || fresh.pending?.selection === undefined || (copying && fresh.pending.stageClaimed !== true)) {
      return yield* Effect.fail(ports.failures.revision(selected.key.plugin))
    }
    yield* input.recheck()
    yield* check
    phase.reason = "cancelled"
    if ((yield* Clock.currentTimeMillis) >= input.deadline) { return yield* Effect.fail(ports.failures.revision(selected.key.plugin)) }
    yield* check
    const next: Installation = { ...fresh.pending.selection, revision: fresh.revision, generationSequence: fresh.generationSequence }
    return { fresh, next }
  })
}

function prepareVersion<P, R, E>(attempt: Attempt<P, R, E>) {
  return Effect.gen(function* () {
    const { initial, selected } = yield* validateVersion(attempt)
    const copying = yield* holdVersion(attempt, initial, selected)
    yield* writeArtifacts(attempt, selected)
    yield* stageVersion(attempt, selected)
    return yield* observePrepared(attempt, copying, selected)
  }).pipe(Effect.map(value => ({ ok: true as const, ...value })), Effect.catch(failure => {
    const denied = safeRefusal(failure)
    if (denied !== "change-refused") { attempt.phase.reason = denied }
    else if (typeof failure === "object" && failure !== null && "code" in failure && failure.code === "host-closed") { attempt.phase.reason = "cancelled" }
    return Effect.succeed({ ok: false as const })
  }))
}

function publishLive<P, R, E>(attempt: Attempt<P, R, E>, fresh: InstallationSlot, next: Installation) {
  const { ports, state, input, operation, phase, check, cleanup, reject } = attempt
  const admit: VersionApplicationInput["admit"] = facts => input.admit(facts).pipe(Effect.andThen(check))
  return Effect.gen(function* () {
    phase.ownership = "native"
    return yield* ports.neighbours.running.update({ current: input.current, next, manifest: input.targetManifest,
    reservation: fresh, deadline: input.deadline, admit, ports: ports.neighbours.portsOf(state.area, id => state.rename(id)),
    adopt: (selected, guard) => adoptVersion(ports, state, input, { selected, guard }) }).pipe(
      Effect.flatMap(result => result.publication === "refused" && ["closed", "attempt-capacity"].includes(result.reason ?? "")
        ? reject(result.reason ?? "change-refused") : Effect.succeed(cleanup(result))),
      Effect.catch(failure => isTag(failure, "SwitchUnavailable")
        ? reject("runtime-unavailable") : Effect.succeed(report(operation, "pending"))))
  })
}

function publishInactive<P, R, E>(attempt: Attempt<P, R, E>, fresh: InstallationSlot, next: Installation) {
  const { ports, input, operation, check, lookup, reject } = attempt
  const admit: VersionApplicationInput["admit"] = facts => input.admit(facts).pipe(Effect.andThen(check))
  return Effect.gen(function* () {
    // Inactive publication has the same canonical business admission; no raw complete path exists.
    const pending = fresh.pending!
    const receipt: SwitchReceipt = { status: "committed", binding: pending.binding, installationId: pending.installationId,
      payload: pending.payload, request: pending.request, head: { generationId: next.generationId, revision: next.headRevision },
      ...(pending.request.expectedHead === undefined ? {} : { previousHead: pending.request.expectedHead }) }
    let refusal: string | undefined
    const committed = yield* ports.selection.completeAdmitted(fresh, { receipt, installation: next }, facts => admit(facts).pipe(
      Effect.catch(failure => { refusal = safeRefusal(failure); return Effect.fail(failure) }))).pipe(
      Effect.as(true), Effect.catch(failure => {
        if (isTag(failure, "AdmissionDenied")) { refusal = "authorization-unavailable" }
        return Effect.succeed(false)
      }))
    if (!committed) {
      const recovered = yield* lookup()
      if (recovered !== undefined) { return { ...report(operation, recovered.status, recovered.status === "rejected" ? recovered.reason : undefined), adoption: "not-requested" as const } }
      return refusal === undefined ? report(operation, "pending", "publication-unobserved") : yield* reject(refusal)
    }
    return { ...report(operation, "committed"), adoption: "not-requested" as const }
  })
}

function executeVersion<P, R, E>(attempt: Attempt<P, R, E>) {
  const { ports, input, operation, phase, lookup, reject } = attempt
  return Effect.gen(function* () {
    // A historical result is read-only, even if current selection/rights have moved.
    const known = yield* lookup()
    if (known !== undefined) {
      if (input.mode === "live") {
        const retained = yield* ports.neighbours.running.reconcile(input.current.key, operation)
        if (retained !== undefined) { phase.ownership = "native"; return retained }
      }
      return { ...report(operation, known.status, known.status === "rejected" ? known.reason : undefined),
        ...(known.status === "committed" && input.mode === "live"
          ? { adoption: "superseded" as const, cleanup: "pending" as const, holds: ["runtime-observation"] }
          : { adoption: "not-requested" as const }) }
    }
    const prepared = yield* prepareVersion(attempt)
    if (!prepared.ok) { return phase.stageAlreadyClaimed ? report(operation, "pending", "preparation-unobserved") : yield* reject(phase.reason) }
    return yield* (input.mode === "live" ? publishLive(attempt, prepared.fresh, prepared.next) : publishInactive(attempt, prepared.fresh, prepared.next))
  })
}

/** One accepted attempt and one scoped copying hold; native handoff retains its own original journal. */
export function applyVersion<P, R, E>(ports: VersionApplicationPorts<P, R, E>, state: AreaState,
  original: VersionApplicationInput): Effect.Effect<VersionProgress> {
  const input = { ...original, reservation: structuredClone(original.reservation), current: structuredClone(original.current),
    targetManifest: structuredClone(original.targetManifest), preparation: structuredClone(original.preparation),
    ...(original.source === undefined ? {} : { source: structuredClone(original.source) }) }
  const accepted = input.reservation.pending
  if (accepted === undefined) { return Effect.succeed(Object.freeze({ ...report("", "refused", "missing-reservation"), ownership: "host" as const })) }
  const attempt = createAttempt(ports, state, input, accepted)
  return Effect.scoped(executeVersion(attempt)).pipe(
    Effect.catch(() => Effect.succeed(report(attempt.operation, "pending", "observation-unavailable"))), Effect.map(attempt.finish))
}
