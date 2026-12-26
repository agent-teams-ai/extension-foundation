import type { Json } from "@extension-foundation/core"
import { Type } from "typebox"
import { Value } from "typebox/value"

export type Waiting = {
  readonly tries: number
  readonly next: number
}

// Type aliases, so that a record is assignable to `Json` as it is.
export type EventRecord = {
  readonly data: Json
  /** The observation of an operation: `data` is its input and output. */
  readonly observed: boolean
  readonly cause: {
    readonly root: string
    readonly depth: number
    readonly subject: { readonly kind: "person" | "agent" | "service"; readonly id: string; readonly for?: string }
  }
  readonly outer: string
  readonly at: number
  /** How many deliveries the root had when this one was made. */
  readonly chain: number
  /** The deliveries still to make, by contribution. */
  readonly waiting: { readonly [contribution: string]: Waiting }
}

const closed = { additionalProperties: false }
const count = Type.Integer({ minimum: 0 })
const subject = Type.Object(
  {
    kind: Type.Union([Type.Literal("person"), Type.Literal("agent"), Type.Literal("service")]),
    id: Type.String(),
    for: Type.Optional(Type.String()),
  },
  closed,
)
const schema = Type.Object(
  {
    data: Type.Unsafe<Json>(Type.Unknown()),
    observed: Type.Boolean(),
    cause: Type.Object({ root: Type.String(), depth: count, subject }, closed),
    outer: Type.String(),
    at: Type.Number(),
    chain: count,
    waiting: Type.Record(Type.String(), Type.Object({ tries: count, next: Type.Number() }, closed)),
  },
  closed,
)

export const parseEventRecord = (value: Json): EventRecord | undefined =>
  Value.Check(schema, value) ? value : undefined

/** Whether one of the ids belongs to an idle plugin: the listener, or the owner of the event or operation. */
export const isHeld = (idle: ReadonlySet<string>, ...ids: readonly string[]): boolean =>
  [...idle].some((plugin) => ids.some((id) => id.startsWith(`${plugin}/`)))

// The key format of `installations`, whose domain other features may not import. Every part ends with "/"
// and never contains one, so a prefix range holds exactly the records below the prefix.
const encoded = (part: string): string => {
  if (part.length === 0 || !part.isWellFormed()) {
    throw new TypeError("a key part must be non-empty well formed text")
  }
  return `${encodeURIComponent(part)}/`
}

export const recordKey = (...parts: readonly string[]): string => parts.map(encoded).join("")

/** `from <= key < to` holds exactly the keys that start with the prefix: "0" follows "/". */
export const prefixRange = (prefix: string): { readonly from: string; readonly to: string } => ({
  from: prefix,
  to: `${prefix.slice(0, -1)}0`,
})

/** The area, name and id that `recordKey` joined, or `undefined` for a key it did not make. */
export const keyParts = (key: string): readonly [string, string, string] | undefined => {
  const [area, name, id, end, ...rest] = key.split("/")
  if (area === undefined || name === undefined || id === undefined || end !== "" || rest.length > 0) {
    return undefined
  }
  try {
    return [decodeURIComponent(area), decodeURIComponent(name), decodeURIComponent(id)]
  } catch {
    return undefined
  }
}
