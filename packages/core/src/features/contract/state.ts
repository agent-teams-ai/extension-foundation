import type { Static, TSchema } from "typebox";
import type { ObjectRef, Field } from "./capabilities.ts";
import { described, frozenCopy } from "./descriptors.ts";
interface StateOptions {
  readonly value: TSchema; readonly initial: unknown; readonly key?: TSchema | undefined; readonly object?: object | undefined
  readonly keep?: "always" | "session" | undefined; readonly for?: "person" | "object" | "everyone" | undefined; readonly allow?: readonly "read"[] | undefined; readonly renamedFrom?: readonly string[] | undefined
}
// --- state: the only data a plugin keeps
// State and ReadableState do not extend each other.
export interface State<K, V> { readonly own: true; readonly k?: (k: K) => void; readonly v?: V }
/** State of another plugin, only for reading. A generated contract package describes it, an author never does. */
export interface ReadableState<K, V, Id extends string = string> { readonly st: Id; readonly own?: never; readonly k?: (k: K) => void; readonly v?: V }
export function defineReadableState<const Id extends `${string}/${string}/${string}`, V extends TSchema>(id: Id, o: { value: V; key?: never }): ReadableState<void, Static<V>, Id>
export function defineReadableState<const Id extends `${string}/${string}/${string}`, K extends TSchema, V extends TSchema>(id: Id, o: { value: V; key: K }): ReadableState<Static<K>, Static<V>, Id>
export function defineReadableState(id: string, { value, key }: { value: TSchema; key?: TSchema | undefined }): unknown {
  return described({ kind: "state", id, st: id, value, ...(key === undefined ? {} : { key }) })
}
export type KeyArg<K> = [K] extends [void] ? [] : [key: K]
export type Whose<F extends string> = { for?: "person" | "everyone"; object?: never } | { for: "object"; object: ObjectRef<F> }
export type StateBase<V extends TSchema> = { value: V; initial: Static<V>; keep?: "always" | "session"; allow?: readonly "read"[]; renamedFrom?: readonly `${string}/${string}/${string}`[] }
export function defineState<V extends TSchema>(id: `${string}/${string}/${string}`, o: StateBase<V> & { key?: never; for?: "person" | "everyone"; object?: never }): State<void, Static<V>>
export function defineState<K extends TSchema, V extends TSchema>(id: `${string}/${string}/${string}`, o: StateBase<V> & { key: K } & Whose<Field<Static<K>>>): State<Static<K>, Static<V>>
export function defineState(id: string, options: StateOptions): unknown {
  const { value, initial, key, object, keep = "always", for: whose = "person", allow = [], renamedFrom } = options
  return described({
    kind: "state", own: true, id, value, initial: frozenCopy(initial), keep, for: whose, allow: Object.freeze([...allow]),
    ...(key === undefined ? {} : { key }),
    ...(object === undefined ? {} : { object }),
    ...(renamedFrom === undefined ? {} : { renamedFrom: frozenCopy(renamedFrom) }),
  })
}
