import { about, fits, levelOf, preferred } from "./covers.ts"
import type { Grant, Wanted } from "./covers.ts"
import { sameObject } from "./objects.ts"
import type { Needed, ObjectId } from "./objects.ts"

/** What the plugin reads and sends through one target. */
export interface Pairs { readonly reads: readonly string[]; readonly sends: readonly string[] }

export interface Judged {
  readonly grants: readonly Grant[]
  readonly trusted: readonly string[]
  readonly wanted: Wanted
  /** The needed object, its containers and `"every"`, nearest first. */
  readonly levels: readonly Needed[]
  readonly flows: Pairs
  /** The target belongs to the plugin that calls: only reading and sending is asked. */
  readonly own: boolean
  /** Reading what is open on the screen. */
  readonly open: boolean
  readonly ordinary: boolean
}

export type Verdict =
  | { readonly kind: "refused" }
  | {
    readonly kind: "passed"
    readonly once: readonly string[]
    /** Only a listing narrows the objects; `denied` are the rows a "no" takes out of them. */
    readonly objects?: "every" | readonly ObjectId[]
    readonly denied?: readonly ObjectId[]
  }
  | { readonly kind: "missing"; readonly pairs?: Pairs }

interface Nearest { readonly refusedAt: number; readonly yes?: Grant }

const ownOf = ({ grants, wanted }: Judged): readonly Grant[] =>
  grants.filter((grant) => about(grant, wanted) && grant.contribution === wanted.contribution)

/** The nearest level with a fitting grant decides; on one level "no" wins. */
function nearest(judged: Judged): Nearest {
  const { wanted, levels } = judged
  const own = ownOf(judged)
  const refusals = own.filter((grant) => grant.answer !== "yes").map((grant) => levelOf(grant, levels))
  const refusedAt = Math.min(...refusals.filter((level) => level !== undefined), Number.POSITIVE_INFINITY)
  for (const [level] of levels.slice(0, refusedAt).entries()) {
    const yes = preferred(own.filter((grant) => levelOf(grant, levels) === level && fits(grant, wanted)))
    if (yes !== undefined) {
      return { refusedAt, yes }
    }
  }
  return { refusedAt }
}

/** Every pair has to be covered by one "yes" of any contribution that is nearer than a "no" of the caller. */
function coverPairs(judged: Judged, refusedAt: number): { readonly missing: boolean; readonly used: readonly Grant[] } {
  const { grants, wanted, levels, flows } = judged
  const consents = grants.filter((grant) => {
    const level = levelOf(grant, levels)
    return about(grant, wanted) && level !== undefined && level < refusedAt && fits(grant, wanted)
  })
  const used = new Set<Grant>()
  let missing = false
  for (const read of flows.reads) {
    for (const send of flows.sends) {
      const consent = preferred(consents.filter(({ reads, sends }) =>
        reads?.includes(read) === true && sends?.includes(send) === true))
      if (consent === undefined) {
        missing = true
      } else {
        used.add(consent)
      }
    }
  }
  return { missing, used: [...used] }
}

const onceOf = (grants: readonly Grant[]): readonly string[] =>
  grants.filter((grant) => grant.lasts === "once").map(({ id }) => id)

/** Trust never answers an important question, and never a new pair. */
const trusts = ({ ordinary, trusted, wanted }: Judged): boolean =>
  ordinary && wanted.who.some((whom) => trusted.includes(whom))

const missing = (judged: Judged, pairs: boolean): Verdict =>
  ({ kind: "missing", ...(pairs ? { pairs: judged.flows } : {}) })

export function judge(judged: Judged): Verdict {
  const { own, open } = judged
  const { refusedAt, yes } = nearest(judged)
  if (yes === undefined && refusedAt !== Number.POSITIVE_INFINITY) {
    return { kind: "refused" }
  }
  const pairs = coverPairs(judged, refusedAt)
  const basic = own || yes !== undefined || open || trusts(judged)
  if (basic && !pairs.missing) {
    return { kind: "passed", once: onceOf([...(yes === undefined || own ? [] : [yes]), ...pairs.used]) }
  }
  return missing(judged, pairs.missing)
}

const distinct = (objects: readonly ObjectId[]): readonly ObjectId[] =>
  objects.filter((object, index) => objects.findIndex((other) => sameObject(object, other)) === index)

/** The one-time grants of the objects that no lasting grant gives anyway. */
function onceNeeded(yes: readonly Grant[]): readonly string[] {
  const lasting = yes.filter((grant) => grant.lasts !== "once")
  return onceOf(yes.filter((grant) => !lasting.some(({ object }) =>
    object === "every" || (grant.object !== "every" && sameObject(object, grant.object)))))
}

/** A listing without an object: any fitting "yes" is enough, and only the rows of its object are seen. */
export function judgeListed(judged: Judged): Verdict {
  const own = ownOf(judged)
  const refusals = own.filter((grant) => grant.answer !== "yes").map((grant) => grant.object)
  const denied = distinct(refusals.filter((object) => object !== "every"))
  const noForAll = refusals.includes("every")
  const yes = own.filter((grant) => fits(grant, judged.wanted)).filter(({ object }) =>
    object === "every" ? !noForAll : !denied.some((refused) => sameObject(refused, object)))
  if (yes.length === 0 && noForAll) {
    return { kind: "refused" }
  }
  // A "yes" that a "no" for everything overrides is no consent to a pair either.
  const pairs = coverPairs(judged, noForAll ? 0 : Number.POSITIVE_INFINITY)
  if (pairs.missing || (yes.length === 0 && !judged.own && !trusts(judged))) {
    return missing(judged, pairs.missing)
  }
  const objects = yes.map(({ object }) => object)
  const every = yes.length === 0 || objects.includes("every")
  return {
    kind: "passed",
    once: [...onceNeeded(judged.own ? [] : yes), ...onceOf(pairs.used)],
    objects: every ? "every" : distinct(objects.filter((object) => object !== "every")),
    denied,
  }
}
