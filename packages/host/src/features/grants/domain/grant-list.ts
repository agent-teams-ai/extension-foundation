import type { Json } from "@extension-foundation/core"
import { Type } from "typebox"
import { Value } from "typebox/value"

export interface GrantObject { readonly type: string; readonly id: readonly string[] }
export interface StoredSubject { readonly kind: "person" | "agent" | "service"; readonly id: string; readonly for?: string }
export interface StoredGrant {
  readonly id: string
  readonly contribution: string
  readonly target: string
  readonly object: GrantObject | "every"
  readonly for: string
  readonly answer: "yes" | "no"
  readonly lasts: "once" | "session" | "always"
  readonly limit?: Json
  readonly reads?: readonly string[]
  readonly sends?: readonly string[]
  readonly input?: string
  readonly root?: string
  readonly takesPart?: true
  readonly by: StoredSubject
  readonly at: number
}
/** `added`: the latest ids ever added. A used or revoked grant stays known, so a replay does not give it again. */
export interface GrantList {
  readonly grants: readonly StoredGrant[]
  readonly trusted: readonly string[]
  readonly added: readonly string[]
}

const closed = { additionalProperties: false }
const text = Type.String()
const texts = Type.Array(text)
const literal = <const T extends string>(...values: readonly T[]) => Type.Union(values.map((value) => Type.Literal(value)))
const object = Type.Union([Type.Object({ type: text, id: texts }, closed), Type.Literal("every")])
const subject = Type.Object(
  { kind: literal("person", "agent", "service"), id: text, for: Type.Optional(text) },
  closed,
)
const grant = Type.Object(
  {
    id: text,
    contribution: text,
    target: text,
    object,
    for: text,
    answer: literal("yes", "no"),
    lasts: literal("once", "session", "always"),
    limit: Type.Optional(Type.Unsafe<Json>({})),
    reads: Type.Optional(texts),
    sends: Type.Optional(texts),
    input: Type.Optional(text),
    root: Type.Optional(text),
    takesPart: Type.Optional(Type.Literal(true)),
    by: subject,
    at: Type.Number(),
  },
  closed,
)
const list = Type.Object({ grants: Type.Array(grant), trusted: texts, added: texts }, closed)

const isList = (value: unknown): value is GrantList => Value.Check(list, value)

/** `undefined` for a corrupt record. The caller reports it and leaves it as it is. */
export const parseGrantList = (value: unknown): GrantList | undefined => (isList(value) ? value : undefined)

const anyJson = Type.Unsafe<Json>({})

/** The value as storage keeps it, checked: what is written must be what a later read accepts. */
export const grantRecord = (held: GrantList): Json | undefined => {
  const value: unknown = JSON.parse(JSON.stringify(held))
  return Value.Check(anyJson, value) && parseGrantList(value) !== undefined ? value : undefined
}

/** At most this many stored grants of one plugin. */
export const STORED_LIMIT = 2000
/** How many added ids are remembered; an unfinished answer is repeated long before this many others. */
const ADDED_KEPT = 2000

export const sameObject = (left: GrantObject | "every", right: GrantObject | "every"): boolean =>
  left === "every" || right === "every"
    ? left === right
    : left.type === right.type && left.id.length === right.id.length && left.id.every((part, at) => part === right.id.at(at))

const replaces = (next: StoredGrant, old: StoredGrant): boolean =>
  next.input === undefined && old.input === undefined && next.contribution === old.contribution &&
  next.target === old.target && next.takesPart === old.takesPart && next.for === old.for && next.lasts === old.lasts && sameObject(next.object, old.object)

/** A once grant that a root activity has used. */
const used = (value: StoredGrant): boolean => value.lasts === "once" && value.root !== undefined

/**
 * Both lists after `add`. An id added before changes nothing; an equal answer is replaced. A used once
 * grant may belong to a root that still runs, so it goes only when the stored limit needs the room.
 */
export function addGrants(
  held: { readonly stored: readonly StoredGrant[]; readonly session: readonly StoredGrant[]; readonly added: readonly string[] },
  next: readonly StoredGrant[],
): { readonly stored: readonly StoredGrant[]; readonly session: readonly StoredGrant[]; readonly added: readonly string[] } {
  const known = new Set([...held.added, ...[...held.stored, ...held.session].map(({ id }) => id)])
  const added = [...held.added]
  let { stored, session } = held
  for (const grant of next) {
    if (known.has(grant.id)) {
      continue
    }
    known.add(grant.id)
    added.push(grant.id)
    const keep = (values: readonly StoredGrant[]) => values.filter((old) => !replaces(grant, old))
    if (grant.lasts === "session") {
      session = [...keep(session), grant]
    } else {
      stored = [...keep(stored), grant]
    }
  }
  if (stored.length > STORED_LIMIT) {
    stored = stored.filter((value) => !used(value))
  }
  return { stored, session, added: added.slice(-ADDED_KEPT) }
}

/**
 * Uses a once grant for a root activity. Used once grants of another root go, the asked one too:
 * `allowed` is true for the first root and for the same root again.
 */
export function useGrant(
  stored: readonly StoredGrant[],
  id: string,
  root: string,
): { readonly stored: readonly StoredGrant[]; readonly allowed: boolean } {
  const kept = stored.filter((value) => !used(value) || value.root === root)
  const found = kept.find((value) => value.id === id)
  if (found === undefined || found.lasts !== "once") {
    return { stored: kept, allowed: false }
  }
  return found.root === root
    ? { stored: kept, allowed: true }
    : { stored: kept.map((value) => (value === found ? { ...found, root } : value)), allowed: true }
}

/** `to` replaces the object `from`; `undefined` removes the grant. */
export const moveGrants = (
  values: readonly StoredGrant[],
  from: GrantObject,
  to: GrantObject | undefined,
): readonly StoredGrant[] =>
  values.flatMap((value) => {
    if (value.object === "every" || !sameObject(value.object, from)) {
      return [value]
    }
    return to === undefined ? [] : [{ ...value, object: to }]
  })
