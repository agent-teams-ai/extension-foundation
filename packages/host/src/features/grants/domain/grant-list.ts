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
/** `added`: retained claim identities. A replay must not restore revoked or previous-session authority. */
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

/** Per-plugin bound on grants and retained claim identities. Retirement needs owner evidence. */
export const STORED_LIMIT = 2000

export const sameObject = (left: GrantObject | "every", right: GrantObject | "every"): boolean =>
  left === "every" || right === "every"
    ? left === right
    : left.type === right.type && left.id.length === right.id.length && left.id.every((part, at) => part === right.id.at(at))

const replaces = (next: StoredGrant, old: StoredGrant): boolean =>
  !(old.lasts === "once" && old.root !== undefined) &&
  next.input === undefined && old.input === undefined && next.contribution === old.contribution &&
  next.target === old.target && next.takesPart === old.takesPart && next.for === old.for && next.lasts === old.lasts && sameObject(next.object, old.object)

/**
 * Both lists after `add`. An id added before changes nothing; an equal answer is replaced.
 * Root and claim retirement are not established here. Capacity never evicts their identities.
 */
export function addGrants(
  held: { readonly stored: readonly StoredGrant[]; readonly session: readonly StoredGrant[]; readonly added: readonly string[] },
  next: readonly StoredGrant[],
  retainClaim: boolean,
): { readonly stored: readonly StoredGrant[]; readonly session: readonly StoredGrant[]; readonly added: readonly string[] } {
  const known = new Set([...held.added, ...[...held.stored, ...held.session].map(({ id }) => id)])
  const added = [...held.added]
  let { stored, session } = held
  for (const one of next) {
    if (known.has(one.id)) {
      continue
    }
    known.add(one.id)
    if (retainClaim) {added.push(one.id)}
    const keep = (values: readonly StoredGrant[]) => values.filter((old) => !replaces(one, old))
    if (one.lasts === "session") {
      session = [...keep(session), one]
    } else {
      stored = [...keep(stored), one]
    }
  }
  return { stored, session, added }
}

/**
 * A once grant belongs to its first root. Unrelated calls cannot retire another root's work.
 * The caller persists the claim with an expected revision before returning admission.
 */
export function useGrant(
  stored: readonly StoredGrant[],
  id: string,
  root: string,
): { readonly stored: readonly StoredGrant[]; readonly allowed: boolean } {
  const found = stored.find((value) => value.id === id)
  if (found === undefined || found.lasts !== "once" || (found.root !== undefined && found.root !== root)) {
    return { stored, allowed: false }
  }
  return found.root === root
    ? { stored, allowed: true }
    : { stored: stored.map((value) => (value === found ? { ...found, root } : value)), allowed: true }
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
