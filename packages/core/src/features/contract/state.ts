import type { Static, TSchema } from "typebox";
import type { ObjectRef, Field } from "./capabilities.ts";
// --- state: the only data a plugin keeps
export interface State<K, V> { readonly k?: (k: K) => void; readonly v?: V }
export type KeyArg<K> = [K] extends [void] ? [] : [key: K]
type Whose<F extends string> = { for?: "person" | "everyone"; object?: never } | { for: "object"; object: ObjectRef<F> }
type StateBase<V extends TSchema> = { value: V; initial: Static<V>; keep?: "always" | "session"; allow?: readonly "read"[] }
export declare const defineState: {
  <V extends TSchema>(id: `${string}/${string}/${string}`, o: StateBase<V> & { key?: never; for?: "person" | "everyone"; object?: never }): State<void, Static<V>>
  <K extends TSchema, V extends TSchema>(id: `${string}/${string}/${string}`, o: StateBase<V> & { key: K } & Whose<Field<Static<K>>>): State<Static<K>, Static<V>>
}
