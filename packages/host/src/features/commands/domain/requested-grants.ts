import type { Json } from "@extension-foundation/core"
import { withSettings } from "./limits.ts"

interface ObjectId {
  readonly type: string
  readonly id: readonly string[]
}
export interface Requested {
  readonly contribution: string
  readonly target: string
  readonly object: ObjectId | "every"
  readonly lasts: "session" | "always"
  readonly everyone?: true
}
export interface Listed {
  readonly kind: string
  readonly contribution?: string
  readonly target?: string
  readonly only?: Json
  readonly reads?: readonly string[]
  readonly sends?: readonly string[]
}
/** What the plugin has now: its permission items and contributions, and the groups of the application. */
export interface Current {
  readonly items: readonly Listed[]
  readonly contributions: readonly {
    readonly id: string
    readonly target: string
    readonly uses: readonly { readonly id: string }[]
  }[]
  readonly groups: ReadonlyMap<string, readonly string[]>
  readonly settings: { readonly [name: string]: Json }
}
/** A grant without who gave it and when. */
export interface Draft {
  readonly contribution: string
  readonly target: string
  readonly object: ObjectId | "every"
  readonly limit?: Json
  readonly reads?: readonly string[]
  readonly sends?: readonly string[]
  readonly takesPart?: true
}

// The request comes from outside: its types are not trusted.
const LASTING: ReadonlySet<string> = new Set(["session", "always"])

const isObject = (value: unknown): boolean =>
  value === "every" ||
  (typeof value === "object" && value !== null && "type" in value && typeof value.type === "string" &&
    "id" in value && Array.isArray(value.id) && value.id.every((part) => typeof part === "string"))

const union = (lists: readonly (readonly string[] | undefined)[]) => [...new Set(lists.flatMap((list) => list ?? []))]

/**
 * The grants that answer one request, or nothing when the plugin does not have this contribution and target. The
 * limit and the two lists come from the items of the plugin, never from the one who asks. A group gives one grant
 * for every part: parts are what the decision judges.
 */
export function draftsOf(wanted: Requested, current: Current): readonly Draft[] | undefined {
  const { contribution, target, object, lasts } = wanted
  const declared = current.contributions.find((entry) => entry.id === contribution)
  if (declared === undefined || !isObject(object) || !LASTING.has(lasts)) {
    return undefined
  }
  const item = current.items.find((entry) =>
    (entry.kind === "need" || entry.kind === "takes-part") && entry.contribution === contribution &&
    entry.target === target)
  const flows = current.items.filter((entry) => entry.kind === "flow" && entry.target === target)
  const reaches = declared.target === target || declared.uses.some((use) => use.id === target)
  if (item === undefined && (flows.length === 0 || !reaches)) {
    return undefined
  }
  const limit = item?.only === undefined ? undefined : withSettings(item.only, current.settings)
  if (item?.only !== undefined && limit === undefined) {
    return undefined
  }
  const common = {
    contribution,
    object,
    ...(limit === undefined ? {} : { limit }),
    ...(flows.length === 0 ? {} : { reads: union(flows.map((flow) => flow.reads)), sends: union(flows.map((flow) => flow.sends)) }),
    ...(item?.kind === "takes-part" ? { takesPart: true as const } : {}),
  }
  return (current.groups.get(target) ?? [target]).map((one) => ({ ...common, target: one }))
}
