import type { Static, TSchema } from "typebox";
import type { ObjectRef, Field } from "./capabilities.ts";
import type { Load } from "./descriptors.ts";
import { isStepName, manifestLimits } from "../manifest/index.ts";
import type { Json } from "../manifest/index.ts";
import { described, frozenCopy } from "./descriptors.ts";
interface StateOptions {
  readonly value: TSchema; readonly initial: unknown; readonly key?: TSchema | undefined; readonly object?: object | undefined
  readonly keep?: "always" | "session" | undefined; readonly for?: "person" | "object" | "everyone" | undefined; readonly allow?: readonly "read"[] | undefined; readonly renamedFrom?: readonly string[] | undefined; readonly steps?: Readonly<Record<string, Load<{ readonly default: Step<any, any> }>>> | undefined
}
// --- state: the only data a plugin keeps
// State and ReadableState do not extend each other.
export interface State<K, V> { readonly own: true; readonly k?: (k: K) => void; readonly v?: V }
/** State of another plugin, only for reading. A generated contract package describes it, an author never does. */
export interface ReadableState<K, V, Id extends string = string> { readonly st: Id; readonly initial: Readonly<V>; readonly own?: never; readonly k?: (k: K) => void; readonly v?: V }
export function defineReadableState<const Id extends `${string}/${string}/${string}`, V extends TSchema>(id: Id, o: { value: V; initial: Static<V>; key?: never }): ReadableState<void, Static<V>, Id>
export function defineReadableState<const Id extends `${string}/${string}/${string}`, K extends TSchema, V extends TSchema>(id: Id, o: { value: V; initial: Static<V>; key: K }): ReadableState<Static<K>, Static<V>, Id>
export function defineReadableState(id: string, { value, initial, key }: { value: TSchema; initial: unknown; key?: TSchema | undefined }): unknown {
  if (initial === undefined) {
    throw new TypeError("a readable state requires its public initial value")
  }
  return described({ kind: "state", id, st: id, value, initial: frozenCopy(initial), ...(key === undefined ? {} : { key }) })
}
export type KeyArg<K> = [K] extends [void] ? [] : [key: K]
export type Whose<F extends string> = { for?: "person" | "everyone"; object?: never } | { for: "object"; object: ObjectRef<F> }
export interface StepAbout { readonly key?: Json }
export interface Step<Before, After> {
  readonly up: (old: Before, about: StepAbout) => After | Promise<After>
  /** Runs when a person goes back to the version before, with the data as they are then. */
  readonly down: ((now: After, about: StepAbout) => Before | Promise<Before>) | "not-possible"
  /** Old values. `down(up(example))` has to give the example again. */
  readonly examples: readonly [Before, ...Before[]]
}
export function defineStep<Before, After>({ up, down, examples }: Step<Before, After>): Step<Before, After> {
  return described({ kind: "step", up, down, examples: frozenCopy(examples) })
}
// A state of one session starts from `initial` each time, so there is nothing to change.
export type StateBase<V extends TSchema> = { value: V; initial: Static<V>; allow?: readonly "read"[]; renamedFrom?: readonly `${string}/${string}/${string}`[] } & (
  | {
    keep?: "always"
    /**
     * Changes of stored data, in the order of the keys. A step is never changed after its version was released;
     * the next change is a new step at the end.
     */
    steps?: { readonly [name: string]: Load<{ readonly default: Step<any, any> }> }
  }
  | { keep: "session"; steps?: never }
)
const checkedSteps = (steps: NonNullable<StateOptions["steps"]>): NonNullable<StateOptions["steps"]> => {
  const names = Object.keys(steps)
  if (names.length > manifestLimits.steps) {
    throw new TypeError(`a state has at most ${manifestLimits.steps} steps`)
  }
  const bad = names.find((name) => !isStepName(name))
  if (bad !== undefined) {
    throw new TypeError(`step name "${bad}" is not of the form [a-z][a-z0-9-]{0,62}`)
  }
  return Object.freeze({ ...steps })
}
export function defineState<V extends TSchema>(id: `${string}/${string}/${string}`, o: StateBase<V> & { key?: never; for?: "person" | "everyone"; object?: never }): State<void, Static<V>>
export function defineState<K extends TSchema, V extends TSchema>(id: `${string}/${string}/${string}`, o: StateBase<V> & { key: K } & Whose<Field<Static<K>>>): State<Static<K>, Static<V>>
export function defineState(id: string, options: StateOptions): unknown {
  const { value, initial, key, object, keep = "always", for: whose = "person", allow = [], renamedFrom, steps } = options
  return described({
    kind: "state", own: true, id, value, initial: frozenCopy(initial), keep, for: whose, allow: Object.freeze([...allow]),
    ...(key === undefined ? {} : { key }),
    ...(object === undefined ? {} : { object }),
    ...(renamedFrom === undefined ? {} : { renamedFrom: frozenCopy(renamedFrom) }),
    ...(steps === undefined ? {} : { steps: checkedSteps(steps) }),
  })
}
