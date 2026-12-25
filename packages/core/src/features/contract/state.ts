import type { Static, TSchema } from "typebox";
import type { ObjectRef, Field } from "./capabilities.ts";
import { described } from "./descriptors.ts";
interface StateOptions {
  readonly value: TSchema; readonly initial: unknown; readonly key?: TSchema | undefined; readonly object?: object | undefined
  readonly keep?: "always" | "session" | undefined; readonly for?: "person" | "object" | "everyone" | undefined; readonly allow?: readonly "read"[] | undefined
}
// --- state: the only data a plugin keeps
export interface State<K, V> { readonly k?: (k: K) => void; readonly v?: V }
export type KeyArg<K> = [K] extends [void] ? [] : [key: K]
export type Whose<F extends string> = { for?: "person" | "everyone"; object?: never } | { for: "object"; object: ObjectRef<F> }
export type StateBase<V extends TSchema> = { value: V; initial: Static<V>; keep?: "always" | "session"; allow?: readonly "read"[] }
export function defineState<V extends TSchema>(id: `${string}/${string}/${string}`, o: StateBase<V> & { key?: never; for?: "person" | "everyone"; object?: never }): State<void, Static<V>>
export function defineState<K extends TSchema, V extends TSchema>(id: `${string}/${string}/${string}`, o: StateBase<V> & { key: K } & Whose<Field<Static<K>>>): State<Static<K>, Static<V>>
export function defineState(id: string, options: StateOptions): unknown {
  const { value, initial, key, object, keep = "always", for: whose = "person", allow = [] } = options
  return described({
    kind: "state", id, value, initial, keep, for: whose, allow: Object.freeze([...allow]),
    ...(key === undefined ? {} : { key }),
    ...(object === undefined ? {} : { object }),
  })
}
