import type { RootLease } from "../ports/lifetime.ts"
import { canonicalJson, collectionOutput, withoutTexts } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import { Clock, Effect } from "effect"
import { activityOf, admit, stillAdmitted } from "./context.ts"
import type { Activity, Neighbours } from "./context.ts"
import { collect } from "./collect.ts"
import { terminalStep } from "./terminal.ts"
import { wrapped } from "./wrappers.ts"
import type { AccessRequest } from "../ports/access.ts"
import type { CallFailure } from "../ports/failures.ts"
import type { Deliveries } from "../use-cases/emit-event.ts"
import type { ReadyOperation, Sets } from "../use-cases/refresh-actions.ts"

export interface Operations extends Neighbours {
  readonly sets: Sets
  readonly deliveries: Deliveries
}

// A participant without a grant does not run and sees nothing.
const prepare = (activity: Activity, operation: ReadyOperation, input: Json) =>
  Effect.gen(function* () {
    const { handler, replacement, checks, wraps } = operation
    const candidates = [replacement, handler].filter((p) => p !== undefined)
    const { granted: answerers, refused } = yield* admit(activity, candidates, input)
    if (answerers.length === 0) {
      return yield* activity.failures.call("denied", refused)
    }
    const allowedChecks = yield* stillAdmitted(activity, checks, input)
    const allowedWraps = yield* stillAdmitted(activity, wraps, input)
    return { answerers, checks: allowedChecks, wraps: allowedWraps }
  })

/** Preserve the Json element type after the runtime array check. */
const isJsonArray = (value: Json): value is readonly Json[] => Array.isArray(value)

interface Run {
  readonly operation: ReadyOperation
  readonly request: AccessRequest
  readonly settle: () => void
}

/** Observe the exact plan and physical owners before waiting; this grants no invocation lease. */
export function prepareOperationWait(operations: Operations, request: AccessRequest) {
  const operation = operations.sets.get(request.area)?.operations.get(request.target)
  if (operation === undefined || !operation.admission.current || (operation.handler ?? operation.replacement) === undefined && !operation.declared.allow.includes("collect")) {return}
  if (operation.collectOwner !== undefined) {return}
  const participants = [operation.replacement, operation.handler, ...operation.checks, ...operation.wraps, ...operation.collects].filter((participant) => participant !== undefined)
  const owners = [...new Set(participants.map(({ plugin }) => plugin))].map(plugin =>
    operations.running.prepareWait({ area: request.area, plugin }, request.cause.deadline))
  if (owners.some(owner => owner === undefined)) {return}
  const present = owners.filter(owner => owner !== undefined)
  return {
    current: () => operation.admission.current && present.every(owner => owner.current()),
    wait: Effect.map(Effect.forEach(present, owner => owner.wait, { concurrency: "unbounded" }), results => results.every(Boolean)),
  }
}

const perform = (activity: Activity, { operation, request, settle }: Run) =>
  Effect.gen(function* () {
    const { answerers, checks, wraps } = yield* prepare(activity, operation, request.input)
    let finalInput = request.input
    const final = (input: Json) => (finalInput = input)
    const { strict, input, output } = operation
    const readOnly = operation.declared.readOnly === true
    const terminal = terminalStep({ activity, request, answerers, checks, output, final, readOnly })
    const original = request.input
    const chain = { activity, strict, input, output, wraps, original, settle, terminal }
    const result = yield* wrapped(chain, { index: 0, input: structuredClone(original), outer: [] })
    return { result, finalInput }
  })

// The deadline covers the work until the innermost step has settled; a known outcome is never a `timeout`.
const withDeadline = <A>(activity: Activity, body: (settle: () => void) => Effect.Effect<A, CallFailure>) =>
  Effect.gen(function* () {
    const timeout = () => activity.failures.call("timeout", "later", { contributions: [...activity.busy].toSorted() })
    const left = activity.cause.deadline - (yield* Clock.currentTimeMillis)
    if (left <= 0) {
      return yield* timeout()
    }
    let settled = false
    const expiry = Effect.sleep(left).pipe(
      Effect.andThen(Effect.suspend(() => (settled ? Effect.never : Effect.fail(timeout())))),
    )
    return yield* Effect.raceFirst(body(() => (settled = true)), expiry)
  })

/** Capture is synchronous; it cannot redirect after authorization or history storage awaits. */
export function captureOperation(operations: Operations, request: AccessRequest, options: { readonly lifetime?: RootLease } = {}) {
  const { area, target } = request
  const operation = operations.sets.get(area)?.operations.get(target)
  if (operation === undefined || !operation.admission.current || (operation.handler ?? operation.replacement) === undefined && !operation.declared.allow.includes("collect")) {return}
  const participants = [operation.replacement, operation.handler, ...operation.checks, ...operation.wraps, ...operation.collects].filter((participant) => participant !== undefined)
  const captured = new Map([...new Set(participants.map(({ plugin }) => plugin))].map((plugin) => {
    const capture = () => operations.running.capture({ area, plugin }, { deadline: request.cause.deadline, ...options })
    if (operation.collectOwner === undefined) {return [plugin, capture()] as const}
    try {return [plugin, capture()] as const} catch {return [plugin, undefined] as const}
  }))
  const plugins = new Map(participants.map((participant) => [participant.id, participant.plugin]))
  const sourceCurrent = (id: string): boolean => {
    const plugin = plugins.get(id)
    if (plugin === undefined) {return false}
    const invocation = captured.get(plugin)
    if (invocation === undefined) {return true} // An unavailable participant has no generation to retain.
    try {
      const observed = operations.running.observe({ area, plugin })
      return observed?.executionId === invocation.executionId && observed.current()
    } catch {return false}
  }
  const current = () => operation.collectOwner?.current ?? operation.admission.current
  const authorities = new Map<string, () => boolean>()
  return {
    shape: { input: canonicalJson(withoutTexts(operation.declared.input)), output: canonicalJson(withoutTexts(operation.declared.allow.includes("collect") ? collectionOutput(operation.declared.output) : operation.declared.output)) },
    current,
    ...(operation.collectOwner === undefined ? {} : { finalize: (value: Json): Json => !isJsonArray(value) ? value : value.filter((row) => {
      if (typeof row !== "object" || row === null || Array.isArray(row) || !("source" in row) || typeof row.source !== "string") {return false}
      if (row.source === operation.application?.builtIn.id) {return current()}
      return operation.collectAdmissions?.get(row.source)?.current === true && sourceCurrent(row.source) && (authorities.get(row.source)?.() ?? true)
    }) }),
    release: Effect.forEach([...captured.values()], (invocation) => invocation?.release ?? Effect.void, { discard: true }),
    run: (execution: AccessRequest, lifetime: RootLease) => Effect.suspend(() => {
      if (!current() || execution.area !== area || execution.target !== target || execution.cause.deadline > request.cause.deadline) {return Effect.fail(operations.failures.call("unavailable", "later"))}
      return Effect.acquireUseRelease(Effect.sync(() => lifetime.retain()), (retained) => {
        const participantCurrent = (participant: import("../../domain/participants.ts").Participant) => current() &&
          (operation.collectAdmissions?.get(participant.id)?.current ?? true)
        const activity = activityOf(operations, area, { cause: execution.cause, current: participantCurrent, lifetime: retained })
        for (const [plugin, invocation] of captured) {activity.captured.set(plugin, invocation)}
        if (operation.declared.allow.includes("collect")) {
          if (!operation.input(execution.input)) {return Effect.fail(operations.failures.call("failed", "never", { reason: "invalid-input" }))}
          return Effect.flatMap(collect(activity, { participants: operation.collects, input: execution.input, matches: operation.output, effects: operation.collectEffects ?? new Map(), authorities, application: operation.application, current, order: operation.reviewOrder ?? [] }), (outcomes) =>
            current() ? Effect.succeed(outcomes.filter((entry) => entry.source === operation.application?.builtIn.id || operation.collectAdmissions?.get(entry.source)?.current === true) as Json)
              : Effect.fail(operations.failures.call("unavailable", "later")))
        }
        const work = withDeadline(activity, (settle) => perform(activity, { operation, request: execution, settle }))
        const observed = Effect.tap(work, ({ result, finalInput }) => operations.deliveries.observed({ area, target, payload: { input: finalInput, output: result }, cause: execution.cause }))
        return Effect.map(observed, ({ result }) => result)
      }, (retained) => Effect.sync(retained.release))
    }),
  }
}
