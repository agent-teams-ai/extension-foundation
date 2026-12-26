import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import { askedFor, distinctLimits, levelsOf, whoOf } from "../../domain/covers.ts"
import type { Grant } from "../../domain/covers.ts"
import { judge, judgeListed } from "../../domain/judge.ts"
import type { Judged, Pairs, Verdict } from "../../domain/judge.ts"
import { isObjectIds, sameNeeded, sameObject } from "../../domain/objects.ts"
import type { Needed, ObjectId } from "../../domain/objects.ts"
import type { Caller } from "../ports/access.ts"
import type { Draft } from "../ports/questions.ts"
import { promised, refused } from "./read.ts"
import type { Refused } from "./read.ts"
import type { Run } from "./run.ts"
import { grantsOf } from "./run.ts"
import type { Target, Use } from "./target.ts"

export interface Granted {
  readonly limits: readonly Json[]
  readonly objects: "every" | readonly ObjectId[]
  readonly denied: readonly ObjectId[]
}

export interface Step {
  readonly caller: Caller
  readonly takesPart: boolean
  readonly input: Json
  readonly target: Target
  readonly units: readonly Target[]
  readonly needed: Needed
  readonly uses: readonly Use[]
  /** A look ahead at an inner call takes no one-time grant: the call itself does. */
  readonly lookAhead: boolean
  /** The input is all of it; only a look ahead may know less. */
  readonly whole: boolean
}

const openHere = ({ run, takesPart, unit, needed }: {
  readonly run: Run
  readonly takesPart: boolean
  readonly unit: Target
  readonly needed: Needed
}, containers: readonly ObjectId[]): boolean =>
  !takesPart && unit.effect === "read" && needed !== "every"
  && [needed, ...containers].some((object) => run.request.cause.open?.some((open) => sameObject(open, object)) === true)

/** Containers are asked only when the answer can depend on them. */
function containersFor(run: Run, step: Step, grants: readonly Grant[]): Effect.Effect<readonly ObjectId[], Refused> {
  const { needed, units, takesPart } = step
  if (needed === "every") {
    return Effect.succeed([])
  }
  const { area, cause } = run.request
  const otherGrant = grants.some((grant) =>
    units.some(({ id }) => id === grant.target) && !sameNeeded(grant.object, needed) && grant.object !== "every")
  const open = cause.open ?? []
  const otherOpen = !takesPart && units.some(({ effect }) => effect === "read")
    && open.length > 0 && !open.some((object) => sameObject(object, needed))
  if (!otherGrant && !otherOpen) {
    return Effect.succeed([])
  }
  return Effect.flatMap(
    promised(() => run.env.rights.containers(area, needed)),
    (found) => (isObjectIds(found) ? Effect.succeed(found) : refused("port")),
  )
}

const flowsOf = (run: Run, step: Step, unit: Target): Pairs => {
  const flows = (run.flows?.get(step.caller.plugin) ?? [])
    .filter(({ target }) => target === step.target.id || target === unit.id)
  return {
    reads: [...new Set(flows.flatMap(({ reads }) => reads))],
    sends: [...new Set(flows.flatMap(({ sends }) => sends))],
  }
}

function draftOf(run: Run, step: Step, missing: {
  readonly unit: Target
  readonly use: Use
  readonly pairs: Pairs | undefined
  readonly digest: string | undefined
}): Draft {
  const { area, cause } = run.request
  const { unit, use, pairs, digest } = missing
  const offered = step.target.capability?.only
  return {
    key: { area, plugin: step.caller.plugin },
    caller: step.caller,
    target: unit.id,
    ...(step.takesPart ? { takesPart: true as const } : {}),
    for: askedFor(cause.subject),
    effect: unit.effect,
    importance: pairs !== undefined || unit.important ? "important" : "ordinary",
    ...(use.only === undefined ? {} : { limit: use.only }),
    ...(use.only === undefined && offered !== undefined && !offered.required ? { noLimit: true as const } : {}),
    ...(pairs === undefined ? {} : { reads: pairs.reads, sends: pairs.sends }),
    items: [{ object: step.needed, ...(digest === undefined ? {} : { input: digest }) }],
    activity: cause.activity,
  }
}

interface Ready {
  readonly grants: readonly Grant[]
  readonly trusted: readonly string[]
  readonly containers: readonly ObjectId[]
  /** Absent: no one-time grant fits. */
  readonly digest: string | undefined
  readonly listed: boolean
}

function verdictOf(run: Run, step: Step, on: { readonly unit: Target; readonly use: Use; readonly ready: Ready }): Verdict {
  const { unit, use, ready } = on
  const { cause } = run.request
  const judged: Judged = {
    grants: ready.grants,
    trusted: ready.trusted,
    wanted: {
      contribution: step.caller.contribution,
      target: unit.id,
      takesPart: step.takesPart,
      who: whoOf(cause.subject),
      ...(ready.digest === undefined ? {} : { digest: ready.digest }),
      root: cause.root,
      excluded: run.excluded,
      ...(use.only === undefined ? {} : { only: use.only }),
    },
    levels: levelsOf(step.needed, ready.containers),
    flows: flowsOf(run, step, unit),
    own: unit.plugin === step.caller.plugin,
    open: openHere({ run, takesPart: step.takesPart, unit, needed: step.needed }, ready.containers),
    ordinary: !unit.important,
  }
  return ready.listed ? judgeListed(judged) : judge(judged)
}

/** A use passes only if every unit passes it, so that a limit never reaches a part it was not granted for. */
function judgeUses(run: Run, step: Step, ready: Ready) {
  const passed: { readonly use: Use; readonly verdicts: readonly Extract<Verdict, { kind: "passed" }>[] }[] = []
  const drafts: Draft[] = []
  for (const use of step.uses) {
    const verdicts = step.units.map((unit) => ({ unit, verdict: verdictOf(run, step, { unit, use, ready }) }))
    if (verdicts.some(({ verdict }) => verdict.kind === "refused")) {
      return null
    }
    const found = verdicts.flatMap(({ verdict }) => (verdict.kind === "passed" ? [verdict] : []))
    if (found.length === step.units.length) {
      passed.push({ use, verdicts: found })
    }
    for (const { unit, verdict } of verdicts) {
      if (verdict.kind === "missing") {
        drafts.push(draftOf(run, step, { unit, use, pairs: verdict.pairs, digest: ready.digest }))
      }
    }
  }
  return { passed, drafts }
}

function resultOf(passed: NonNullable<ReturnType<typeof judgeUses>>["passed"]): Granted {
  const verdicts = passed.flatMap((entry) => entry.verdicts)
  const limits = passed.flatMap(({ use }) => (use.only === undefined ? [] : [use.only]))
  const objects = verdicts.map((verdict) => verdict.objects ?? "every")
  return {
    limits: limits.length < passed.length ? [] : distinctLimits(limits),
    objects: objects.includes("every") ? "every" : objects.flatMap((entry) => (entry === "every" ? [] : entry)),
    denied: verdicts.flatMap((verdict) => verdict.denied ?? []),
  }
}

/** Steps 5: a grant for every unit, or a note of what has to be asked. */
export function grantStep(run: Run, step: Step): Effect.Effect<Granted, Refused> {
  return Effect.gen(function* () {
    const key = { area: run.request.area, plugin: step.caller.plugin }
    const { grants, trusted } = yield* grantsOf(run, key)
    const containers = yield* containersFor(run, step, grants)
    const { capability } = step.target
    const listed = capability?.listed === true && capability.object === undefined && capability.parts === undefined
    const digest = step.whole ? run.env.sha256(canonicalJson(step.input)) : undefined
    const judged = judgeUses(run, step, { grants, trusted, containers, digest, listed })
    if (judged === null) {
      return yield* refused("refused")
    }
    // Nothing passed and nothing to ask would read as granted below.
    if (judged.passed.length === 0 && judged.drafts.length === 0) {
      return yield* refused("undeclared")
    }
    if (judged.passed.length === 0) {
      run.missing.push(...judged.drafts)
    } else if (!step.lookAhead) {
      for (const id of judged.passed.flatMap(({ verdicts }) => verdicts.flatMap(({ once }) => once))) {
        run.once.set(id, key)
      }
    }
    return resultOf(judged.passed)
  })
}
