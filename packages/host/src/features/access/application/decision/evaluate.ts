import { canonicalJson } from "@extension-foundation/core"
import type { Json, NeedUse } from "@extension-foundation/core"
import { Effect } from "effect"
import { contractMiss } from "../../domain/compatibility.ts"
import { innerNeed, knowsAll, namesObject, namesSettings } from "../../domain/inner-needs.ts"
import { isFields, neededObject, objectSource } from "../../domain/objects.ts"
import type { Fields, Needed } from "../../domain/objects.ts"
import type { Caller, TargetFacts } from "../ports/access.ts"
import type { RightsQuestion } from "../ports/rights.ts"
import { grantStep } from "./grant-step.ts"
import type { Granted } from "./grant-step.ts"
import { promised, refused } from "./read.ts"
import type { Refused } from "./read.ts"
import { settingsOf } from "./run.ts"
import type { Run } from "./run.ts"
import { answersOperation, countedUses, declaredUses, findTarget, unitsOf } from "./target.ts"
import type { Target } from "./target.ts"

const DEPTH_LIMIT = 16

/** The request itself, or one inner call it declares. */
export interface Call {
  readonly target: string
  readonly input: Json
  readonly caller?: Caller
  readonly takesPart: boolean
  readonly depth: number
  /** Of an inner call: the needed object and the one `needs` entry it comes from. */
  readonly inner?: { readonly needed: Needed; readonly use: NeedUse; readonly whole: boolean }
}

/** Step 4: the rules of the application. */
function rightsStep(run: Run, call: {
  readonly target: Target
  readonly units: readonly Target[]
  readonly needed: Needed
}): Effect.Effect<void, Refused> {
  const { target, units, needed } = call
  if (target.kind === "operation" || (target.kind !== "capability" && target.object === undefined)) {
    return Effect.void
  }
  const { area, cause } = run.request
  const questions = units.map(({ id, effect }): RightsQuestion =>
    ({ action: id, effect, ...(needed === "every" ? {} : { object: needed }) }))
  return Effect.flatMap(
    promised(() => run.env.rights.may(cause.subject, area, questions)),
    (answers) => Array.isArray(answers) && answers.length === questions.length
      // `every` alone would skip the holes of a sparse answer.
      && Array.from(answers).every((may) => may === true)
      ? Effect.void
      : refused("no-right"),
  )
}

/** Step 1a: an operation that only reads stays one, whoever answers it now. */
const readOnlyStep = ({ readOnly, effect }: Target): Effect.Effect<void, Refused> =>
  readOnly === true && effect !== "read" ? refused("read-only") : Effect.void

/** Step 3a: a need of an answer says which object it is about, or the grant for another one would serve. */
function objectStep(target: Target, uses: readonly NeedUse[]): Effect.Effect<void, Refused> {
  const { object } = target
  // One use without it is enough to refuse: the call may have been let through by that very one.
  return object === undefined || uses.every((use) => namesObject(use, object))
    ? Effect.void
    : refused("need-without-object")
}

/** Steps 2, 3 and 3a: what the caller declared for this target. */
function usesStep(run: Run, call: Call & { readonly caller: Caller }, target: Target) {
  return Effect.gen(function* () {
    const { caller, takesPart, inner } = call
    const declared = yield* declaredUses(run.known.facts, { caller, takesPart, target: target.id })
    const uses = inner === undefined ? declared : [inner.use]
    const counted = yield* countedUses(target.capability, uses, settingsOf(run, caller.plugin))
    if (!takesPart && (inner !== undefined || answersOperation(run.known.facts, caller))) {
      yield* objectStep(target, declared)
    }
    return counted
  })
}

/** Step 1b: a contribution reaches only the capability contract that its manifest recorded. */
function contractStep(run: Run, call: Call, target: Target): Effect.Effect<void, Refused> {
  const { caller } = call
  if (caller === undefined || target.kind !== "capability" || target.capability === undefined) {
    return Effect.void
  }
  const entry = run.known.facts?.contributions.find((candidate) =>
    candidate.caller.plugin === caller.plugin && candidate.caller.contribution === caller.contribution)
  const declared = entry?.needs?.find((need) => need.id === target.id)?.contract
  if (declared === undefined) {
    return Effect.void
  }
  const miss = contractMiss(declared, target.capability.contract)
  return miss === undefined ? Effect.void : refused(miss === "absent" ? "capability-absent" : "capability-incompatible")
}

/** Steps 1 to 6 for one call. What is missing is collected in the run; every other shortfall fails. */
export function check(run: Run, call: Call): Effect.Effect<Granted, Refused> {
  return Effect.gen(function* () {
    const { caller, takesPart, input, inner } = call
    const target = yield* findTarget(run.known, call.target)
    yield* readOnlyStep(target)
    yield* contractStep(run, call, target)
    if (takesPart && caller === undefined) {
      return yield* refused("undeclared")
    }
    const uses = caller === undefined ? [] : yield* usesStep(run, { ...call, caller }, target)
    const units = yield* unitsOf(run.known, target)
    const needed = inner?.needed ?? neededObject(target.object, objectSource(target.kind, input))
    yield* rightsStep(run, { target, units, needed })
    const lookAhead = inner !== undefined
    const granted: Granted = caller === undefined
      ? { limits: [], objects: "every", denied: [] }
      : yield* grantStep(run, {
        caller, takesPart, input, target, units, needed, uses, lookAhead, whole: inner?.whole !== false,
      })
    if (target.kind === "operation" && !takesPart) {
      const outer = isFields(input) ? input : {}
      yield* innerStep(run, { needs: target.needs, outer, depth: call.depth })
    }
    return granted
  })
}

/** Step 6: everything an operation needs inside is checked before any of it runs. */
function innerStep(run: Run, from: {
  readonly needs: TargetFacts["needs"]
  readonly outer: Fields
  readonly depth: number
}): Effect.Effect<void, Refused> {
  return Effect.forEach(from.needs, ({ caller, use }) => Effect.gen(function* () {
    if (use.optional === true) {
      return
    }
    const target = yield* findTarget(run.known, use.id)
    // Both hold whatever the fields turn out to be, so neither waits for the call.
    yield* readOnlyStep(target)
    yield* objectStep(target, [use])
    const settings = namesSettings(use) ? yield* settingsOf(run, caller.plugin) : {}
    const found = innerNeed(use, { outer: from.outer, settings }, target.object)
    if (found === "skip") {
      return
    }
    const { known, needed } = found
    const object = needed === "every" ? "every" : [needed.type, ...needed.id]
    // By contribution too: what one caller may do says nothing about another one.
    const on = use.on === undefined ? null : canonicalJson(use.on)
    const only = use.only === undefined ? null : use.only
    const key = canonicalJson([caller.contribution, use.id, on, only, known, object])
    if (run.seen.has(key)) {
      return
    }
    run.seen.add(key)
    const depth = from.depth + 1
    if (depth > DEPTH_LIMIT) {
      return yield* refused("too-deep")
    }
    yield* check(run, { target: use.id, input: known, caller, takesPart: false, depth, inner: { needed, use, whole: knowsAll(target.input, known) } })
  }), { discard: true })
}
