import { canonicalJson, limitCovers } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import { isFields, sameNeeded } from "./objects.ts"
import type { Fields, Needed, ObjectId } from "./objects.ts"

export interface Subject { readonly kind: "person" | "agent" | "service"; readonly id: string; readonly for?: string }

export interface Grant {
  readonly id: string
  readonly contribution: string
  readonly target: string
  readonly object: ObjectId | "every"
  readonly for: string
  readonly answer: "yes" | "no"
  readonly lasts: "once" | "session" | "always"
  readonly limit?: Json
  readonly reads?: readonly string[]
  readonly sends?: readonly string[]
  readonly input?: string
  readonly root?: string
  /** Consent to take part in the target, not to call it. */
  readonly takesPart?: true
}

/** What a grant has to fit: one use of one contribution, for one input of one root activity. */
export interface Wanted {
  readonly contribution: string
  readonly target: string
  /** Taking part in the target, not calling it. */
  readonly takesPart: boolean
  readonly who: readonly string[]
  /** Absent in a check ahead that does not know the whole input. */
  readonly digest?: string
  readonly root: string
  /** One-time grants that another root activity took meanwhile. */
  readonly excluded: ReadonlySet<string>
  readonly only?: Json
}

const personOf = (subject: Subject): string | undefined => {
  if (subject.kind === "person") {
    return subject.id === "" ? undefined : `person:${subject.id}`
  }
  return subject.kind === "agent" && subject.for !== undefined && subject.for !== "" ? `person:${subject.for}` : undefined
}

/** The values of `for` that speak about this subject. */
export function whoOf(subject: Subject): readonly string[] {
  const person = personOf(subject)
  return person === undefined ? ["everyone"] : [person, "everyone"]
}

/** Who is asked: the person, or whoever manages the installation. */
export const askedFor = (subject: Subject): string => personOf(subject) ?? "managers"

/** A grant to take part says nothing about calling, and the other way round: neither "yes" nor "no". */
export const about = (grant: Grant, wanted: Wanted): boolean =>
  grant.target === wanted.target && (grant.takesPart === true) === wanted.takesPart && wanted.who.includes(grant.for)

function usable(grant: Grant, wanted: Wanted): boolean {
  if (grant.lasts === "session" || grant.lasts === "always") {
    return true
  }
  return !wanted.excluded.has(grant.id)
    // Two absent values must not be equal.
    && wanted.digest !== undefined && grant.input === wanted.digest
    && (grant.root === undefined || grant.root === wanted.root)
}

/** A "yes" whose limit covers the use; whose contribution it is, the caller checks. */
export const fits = (grant: Grant, wanted: Wanted): boolean =>
  grant.answer === "yes" && limitCovers(grant.limit, wanted.only) && usable(grant, wanted)

/** A lasting grant is taken before a one-time one, so that the latter is not used up for nothing. */
export const preferred = (grants: readonly Grant[]): Grant | undefined =>
  grants.find((grant) => grant.lasts !== "once") ?? grants.at(0)

/** Nearest first. */
export const levelsOf = (needed: Needed, containers: readonly ObjectId[]): readonly Needed[] =>
  needed === "every" ? ["every"] : [needed, ...containers, "every"]

/** The position of the level of this grant, or nothing when it speaks about another object. */
export function levelOf(grant: Grant, levels: readonly Needed[]): number | undefined {
  const index = levels.findIndex((level) => sameNeeded(level, grant.object))
  return index === -1 ? undefined : index
}

const isSetting = (value: Fields): value is Fields & { readonly setting: string } =>
  Object.keys(value).length === 1 && Object.hasOwn(value, "setting") && typeof value.setting === "string"

const isList = (value: Json): value is readonly Json[] => Array.isArray(value)

/** The limit with the settings put in; nothing when a setting is not there or is not a text. */
export function withSettings(only: Json, settings: Fields): Json | undefined {
  if (isList(only)) {
    const list = only.map((entry) => withSettings(entry, settings))
    return list.every((entry) => entry !== undefined) ? list : undefined
  }
  if (!isFields(only)) {
    return only
  }
  if (isSetting(only)) {
    const value = new Map(Object.entries(settings)).get(only.setting)
    return typeof value === "string" ? value : undefined
  }
  const entries: [string, Json][] = []
  for (const [name, entry] of Object.entries(only)) {
    const resolved = withSettings(entry, settings)
    if (resolved === undefined) {
      return undefined
    }
    entries.push([name, resolved])
  }
  return Object.fromEntries(entries)
}

/** Each limit once, compared as canonical JSON. */
export const distinctLimits = (limits: readonly Json[]): readonly Json[] =>
  [...new Map(limits.map((limit) => [canonicalJson(limit), limit])).values()]
