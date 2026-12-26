import { canonicalJson, limitCovers } from "@extension-foundation/core"
import type { EffectKind, NeedUse } from "@extension-foundation/core"
import { wholeOf } from "./items.ts"
import type { Item } from "./items.ts"
import type { Importance } from "./sources.ts"

const EFFECTS: readonly EffectKind[] = ["read", "change", "send", "run"]
const IMPORTANCES: readonly Importance[] = ["ordinary", "important"]

type Of<K extends Item["kind"]> = Extract<Item, { readonly kind: K }>
type Ranked = { readonly effect: EffectKind; readonly importance: Importance }

const notHigher = (before: Ranked, after: Ranked): boolean =>
  EFFECTS.indexOf(after.effect) <= EFFECTS.indexOf(before.effect)
  && IMPORTANCES.indexOf(after.importance) <= IMPORTANCES.indexOf(before.importance)

const sameBinding = (before: NeedUse["on"], after: NeedUse["on"]): boolean =>
  before === undefined || before === "every"
  || (after !== undefined && canonicalJson(before) === canonicalJson(after))

const needCovers = (before: Of<"need">, after: Of<"need">): boolean =>
  before.contribution === after.contribution && before.target === after.target
  && (!before.optional || after.optional)
  && sameBinding(before.on, after.on)
  && limitCovers(before.only, after.only)
  && notHigher(before, after)

const covers = (before: Item, after: Item): boolean => {
  switch (after.kind) {
    case "need":
      return before.kind === "need" && needCovers(before, after)
    case "secret": {
      const known = before.kind === "secret" && before.name === after.name ? new Set(before.to) : undefined
      return known !== undefined && after.to.every((address) => known.has(address))
    }
    case "takes-part":
      return wholeOf(before) === wholeOf(after)
    case "opens":
      return before.kind === "opens" && before.operation === after.operation
        && notHigher(before, after) && (!before.readOnly || after.readOnly)
    case "background":
      return before.kind === "background" && before.contribution === after.contribution
        && before.everyMs > 0 && after.everyMs >= before.everyMs
    case "flow":
      return false
  }
}

const pairsOf = (flow: Of<"flow">): readonly string[] =>
  flow.reads.flatMap((read) => flow.sends.map((send) => canonicalJson([read, send])))

/** The items of `after` that `before` did not cover; what cannot be compared is grown. */
export function grown<T extends Item>(before: readonly Item[], after: readonly T[]): readonly T[] {
  // A pair is known whatever the target of the old flow was.
  const pairs = new Set(before.flatMap((item) => (item.kind === "flow" ? pairsOf(item) : [])))
  return after.filter((item) =>
    item.kind === "flow"
      ? !pairsOf(item).every((pair) => pairs.has(pair))
      : !before.some((old) => covers(old, item)))
}
