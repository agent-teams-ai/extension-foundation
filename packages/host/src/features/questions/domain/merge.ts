import { canonicalJson } from "@extension-foundation/core"
import type { EffectKind, Json } from "@extension-foundation/core"
import { Type } from "typebox"
import { Value } from "typebox/value"

export interface AskedObject { readonly type: string; readonly id: readonly string[] }
export interface Item { readonly object: AskedObject | "every"; readonly input?: string }
export interface Person { readonly kind: "person" | "agent" | "service"; readonly id: string; readonly for?: string }
export interface Given {
  readonly answer: "once" | "session" | "always" | "no"
  readonly object?: AskedObject | "every"
  readonly for: string
  readonly by: Person
  readonly at: number
}
export interface Asked {
  readonly key: { readonly area: string; readonly plugin: string }
  readonly caller: { readonly plugin: string; readonly version: string; readonly contribution: string }
  readonly target: string
  readonly takesPart?: true
  readonly for: string
  readonly effect: EffectKind
  readonly importance: "ordinary" | "important"
  readonly limit?: Json
  readonly noLimit?: true
  readonly reads?: readonly string[]
  readonly sends?: readonly string[]
  readonly items: readonly Item[]
  readonly activity: string
  readonly at: number
}
/** A record of a question; `given` once an answer is claimed. */
export interface StoredQuestion extends Asked {
  readonly revision: number
  readonly more: boolean
  readonly given?: Given
  /** Durable logical retirement: grant publication settled and this claim can never add again. */
  readonly applied?: true
}

const closed = { additionalProperties: false }
const text = Type.String()
const texts = Type.Array(text)
const literal = <const T extends string>(...values: readonly T[]) => Type.Union(values.map((value) => Type.Literal(value)))
const object = Type.Union([Type.Object({ type: text, id: texts }, closed), Type.Literal("every")])
const given = Type.Object(
  {
    answer: literal("once", "session", "always", "no"),
    object: Type.Optional(object),
    for: text,
    by: Type.Object({ kind: literal("person", "agent", "service"), id: text, for: Type.Optional(text) }, closed),
    at: Type.Number(),
  },
  closed,
)
const question = Type.Object(
  {
    revision: Type.Integer(),
    key: Type.Object({ area: text, plugin: text }, closed),
    caller: Type.Object({ plugin: text, version: text, contribution: text }, closed),
    target: text,
    takesPart: Type.Optional(Type.Literal(true)),
    for: text,
    effect: literal("read", "change", "send", "run"),
    importance: literal("ordinary", "important"),
    limit: Type.Optional(Type.Unsafe<Json>({})),
    noLimit: Type.Optional(Type.Literal(true)),
    reads: Type.Optional(texts),
    sends: Type.Optional(texts),
    items: Type.Array(Type.Object({ object, input: Type.Optional(text) }, closed)),
    more: Type.Boolean(),
    activity: text,
    at: Type.Number(),
    given: Type.Optional(given),
    applied: Type.Optional(Type.Literal(true)),
  },
  closed,
)

const isQuestion = (value: unknown): value is StoredQuestion => Value.Check(question, value)

/** `undefined` for a corrupt record. */
export const parseQuestion = (value: unknown): StoredQuestion | undefined => (isQuestion(value) ? value : undefined)

const anyJson = Type.Unsafe<Json>({})

/** The value as storage keeps it, checked: what is written must be what a later read accepts. */
export const questionRecord = (stored: StoredQuestion): Json | undefined => {
  const value: unknown = JSON.parse(JSON.stringify(stored))
  return Value.Check(anyJson, value) && parseQuestion(value) !== undefined ? value : undefined
}

export const MAX_ITEMS = 100
export const MAX_OPEN = 20

export const sameObject = (left: AskedObject | "every", right: AskedObject | "every"): boolean =>
  left === "every" || right === "every"
    ? left === right
    : left.type === right.type && left.id.length === right.id.length && left.id.every((part, at) => part === right.id.at(at))

const sameItem = (left: Item, right: Item): boolean => left.input === right.input && sameObject(left.object, right.object)

const RANK: readonly EffectKind[] = ["read", "change", "send", "run"]

const united = (left: readonly string[] | undefined, right: readonly string[] | undefined) => {
  if (left === undefined && right === undefined) {
    return
  }
  return [...new Set([...(left ?? []), ...(right ?? [])])]
}

/** Adds the new items; one beyond the limit is dropped and marked by `more`. */
function withItems(held: readonly Item[], added: readonly Item[]) {
  const items = [...held]
  let dropped = false
  for (const item of added) {
    if (items.some((other) => sameItem(other, item))) {
      continue
    }
    if (items.length === MAX_ITEMS) {
      dropped = true
    } else {
      items.push(item)
    }
  }
  return { items, dropped }
}

const boundOf = ({ limit, noLimit }: { readonly limit?: Json; readonly noLimit?: true }): string =>
  canonicalJson([limit === undefined ? [] : [limit], noLimit === true])

/** A question that nothing was asked about yet, under the given revision. */
export function freshQuestion(asked: Asked, revision: number): StoredQuestion {
  const { items, dropped } = withItems([], asked.items)
  return { ...asked, items, more: dropped, revision }
}

const grew = (held: StoredQuestion, next: StoredQuestion): boolean =>
  next.items.length > held.items.length || next.more !== held.more || next.effect !== held.effect ||
  next.importance !== held.importance || (next.reads?.length ?? 0) > (held.reads?.length ?? 0) ||
  (next.sends?.length ?? 0) > (held.sends?.length ?? 0)

/**
 * The question after another `ask` of the same key, with a revision one higher, or `undefined` if
 * nothing was added. Another limit replaces the question.
 */
export function mergeQuestion(held: StoredQuestion, asked: Asked): StoredQuestion | undefined {
  const revision = held.revision + 1
  if (boundOf(held) !== boundOf(asked)) {
    return freshQuestion(asked, revision)
  }
  const { items, dropped } = withItems(held.items, asked.items)
  const reads = united(held.reads, asked.reads)
  const sends = united(held.sends, asked.sends)
  const effect = RANK.indexOf(asked.effect) > RANK.indexOf(held.effect) ? asked.effect : held.effect
  const importance = asked.importance === "important" ? asked.importance : held.importance
  const more = held.more || dropped
  const next = { ...held, items, more, effect, importance, ...(reads && { reads }), ...(sends && { sends }) }
  if (!grew(held, next)) {
    return
  }
  const latest = asked.at >= held.at ? asked : held
  return { ...next, caller: latest.caller, activity: latest.activity, at: latest.at, revision }
}
