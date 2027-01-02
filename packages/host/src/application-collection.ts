import { collectionContract, collectionShape } from "@extension-foundation/core"
import { createHash } from "node:crypto"
import type { CollectionEntry, DefinedCollection, In, Json, Out } from "@extension-foundation/core"
import { Type } from "typebox"
import { Value } from "typebox/value"
import type { ApplicationCollection } from "./features/actions/collection.ts"

export type CollectionFinding<O> = Out<O> extends readonly CollectionEntry<infer T>[] ? T : never
const declaration = Symbol("application-collection")
const freezeTree = (value: unknown): void => {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) {return}
  for (const child of Object.values(value)) {freezeTree(child)}
  Object.freeze(value)
}

export const isApplicationCollection = (value: unknown): boolean =>
  typeof value === "object" && value !== null && declaration in value

/** One application-owned reviewer and its immutable collection declaration. */
export function applicationCollection<O extends DefinedCollection>(definition: O, options: {
  readonly area: string
  readonly builtIn: { readonly id: string; readonly run: (input: In<O>, signal: AbortSignal) => Promise<CollectionFinding<O> | null> }
  readonly order: readonly string[]
}): ApplicationCollection {
  const shape = collectionShape(definition)
  if (!options.area || !options.builtIn.id || new Set(options.order).size !== options.order.length) {throw new TypeError("invalid application collection")}
  const { run } = options.builtIn
  const input = structuredClone(shape.input), finding = structuredClone(shape.finding)
  freezeTree(input)
  freezeTree(finding)
  const contract = collectionContract(definition, (text) => createHash("sha256").update(text).digest("hex"))
  const marker = Object.fromEntries([[declaration, true]])
  return Object.freeze({ ...marker, area: options.area, id: shape.id, contract, input, finding, order: Object.freeze([...options.order]),
    builtIn: Object.freeze({ id: options.builtIn.id, run: async (value: Json, signal: AbortSignal) => {
      if (!Value.Check(Type.Unsafe<In<O>>(input), value)) {throw new TypeError("invalid collection input")}
      const result = await run(value, signal)
      if (result === null) {return null}
      if (!Value.Check(Type.Unsafe<Json>(finding), result)) {throw new TypeError("invalid collection finding")}
      return result
    } }),
  })
}
