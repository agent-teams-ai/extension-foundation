import type { Static, TSchema } from "typebox";
import type { Target, Field, Need, Needs } from "./capabilities.ts";
import type { Ctx } from "./context.ts";
import { contribution } from "./contributions.ts";
import type { Options } from "./contributions.ts";
import { described, frozenCopy, toUse, useOf, usesOf } from "./descriptors.ts";
import type { Load, DescribedContribution, UseOptions } from "./descriptors.ts";
import type { ManifestAction, NeedUse } from "../manifest/index.ts";
import type { FitsRun, Uses } from "./places.ts";
// --- operations
export type Verdict = true | { readonly refuse: string }
export type OpAllow = "handle" | "check" | "wrap" | "observe" | "replace" | "collect"
export type Verbs<I, O, A extends OpAllow> =
  & ("collect" extends A ? { collect<C, N extends Need = never>(id: string, o: Uses<N> & { run: Load<{ readonly run: (input: Readonly<I>, ctx: C) => Promise<O | null> }> } & FitsRun<N, C>): DescribedContribution } : {})
  & ("check" extends A ? { check<C, N extends Need = never>(id: string, o: Uses<N> & { run: Load<{ readonly run: (input: Readonly<I>, ctx: C) => Promise<Verdict> }> } & FitsRun<N, C>): DescribedContribution } : {})
  & ("wrap" extends A ? { wrap<C, N extends Need = never>(id: string, o: Uses<N> & { run: Load<{ readonly run: (input: Readonly<I>, next: (input: I) => Promise<O>, ctx: C) => Promise<O> }> } & FitsRun<N, C>): DescribedContribution } : {})
  & ("observe" extends A ? { observe<C, N extends Need = never>(id: string, o: Uses<N> & { run: Load<{ readonly run: (done: { readonly input: Readonly<I>; readonly output: Readonly<O> }, ctx: C) => Promise<void> }> } & FitsRun<N, C>): DescribedContribution } : {})
  & ("replace" extends A ? { replace<C, N extends Need = never>(id: string, o: Uses<N> & { run: Load<{ readonly run: (input: Readonly<I>, ctx: C) => Promise<O> }> } & FitsRun<N, C>): DescribedContribution } : {})
export type HandleUses<U, N extends Need> = [U] extends [never] ? { uses?: Needs<N> } : { uses?: { "remove uses: the operation declares them": never } }
export type FitsHandle<Id extends string, U, N extends Need, C> = [U] extends [never] ? FitsRun<N, C> : [Ctx<{ operation: { readonly op: Id; readonly u?: U } }>] extends [C] ? unknown : { "the file expects a need missing in the operation": never }
export type OpOn<Id extends string, I, O, Obj extends string> = [Exclude<Obj, "none">] extends [never] ? {} : { readonly object?: Obj | readonly [Obj, ...Obj[]]; readonly on: (bind: Record<Exclude<Obj, "none">, Target> | "every") => BoundOp<Id, I, O, Obj> }
export interface BoundOp<Id extends string, I, O, Obj extends string = string> {
  readonly op: Id; readonly in?: I; readonly out?: O; readonly bound: true
  with(o: UseOptions & { readonly only?: never }): BoundOp<Id, I, O, Obj>
  readonly on: (bind: Record<Exclude<Obj, "none">, Target> | "every") => BoundOp<Id, I, O, Obj>
}
export type Operation<I, O, A extends OpAllow, Id extends string = string, U = never, Obj extends string = never> = { readonly u?: U; readonly op: Id; readonly in?: I; readonly out?: O; handle<C, N extends Need = never>(name: string, o: HandleUses<U, N> & { run: Load<{ readonly run: (input: Readonly<I>, ctx: C) => Promise<O> }> } & FitsHandle<Id, U, N, C>): DescribedContribution } & OpOn<Id, I, O, Obj> & Verbs<I, O, A>
/** A complete operation definition; a bound use or a bare ID cannot be used as a definition. */
export type DefinedOperation = { readonly op: string; readonly in?: unknown; readonly out?: unknown; readonly handle: (...args: never[]) => unknown }
export type DefinedCollection = { readonly op: string; readonly in?: unknown; readonly out?: unknown; readonly collect: (...args: never[]) => unknown }
export type DefinedCallable = DefinedOperation | DefinedCollection
export type In<T> = T extends { readonly in?: infer I } ? Readonly<Exclude<I, undefined>> : never
export type Out<T> = T extends { readonly out?: infer O } ? Exclude<O, undefined> : never
export type Next<T> = (input: In<T>) => Promise<Out<T>>
export type Done<T> = { readonly input: In<T>; readonly output: Readonly<Out<T>> }
export type ObjectRule<U> = U extends { readonly bound: true } ? unknown : U extends { readonly on: (bind: any) => unknown; readonly object?: infer Obj } ? ([Exclude<Obj, undefined | "none">] extends [never] ? unknown : { "this need has an object: add .on(...)": never }) : unknown
export type RequestRule<A, Obj> = "handle" extends A ? [Obj] extends [never] ? { "a request states object: a field of the input or none": never } : unknown : unknown
// "none", or a frozen list of input fields, also for one field.
const objectFields = (object: string | readonly string[]): "none" | readonly string[] => {
  if (object === "none") {
    return object
  }
  const fields = typeof object === "string" ? [object] : [...object]
  if (fields.length === 0 || new Set(fields).size !== fields.length || fields.includes("none")) {
    throw new TypeError(`object expects "none", a field or a list of different fields`)
  }
  return Object.freeze(fields)
}
export const defineOperation: <const Id extends `${string}/${string}/${string}`, I extends TSchema, O extends TSchema, const A extends Exclude<OpAllow, "collect"> = never, const U extends Need = never, const Obj extends Field<Static<I>> | "none" = never>(id: Id, o: { input: I; output: O; allow?: readonly A[]; uses?: readonly (U extends unknown ? U & ObjectRule<U> : never)[]; object?: Obj | readonly [Obj, ...Obj[]]; readOnly?: true; long?: true; raise?: { effect?: "change" | "send" | "run"; importance?: "important" }; onWrapError?: "stop"; renamedFrom?: readonly `${string}/${string}/${string}`[] } & RequestRule<A, Obj>) => Operation<Static<I>, Static<O>, A, Id, U, Obj> = (id, options) => {
  const { input, output, allow, uses, object, readOnly, long, raise, onWrapError, renamedFrom } = options
  const needs = (uses ?? []).map(toUse)
  const verb = (action: ManifestAction) => (name: string, { uses: declared, run }: Options) =>
    contribution({ action, target: id, name, uses: usesOf(declared), refs: [source], load: run })
  const source = {
    kind: "operation" as const, id, op: id, input, output,
    allow: Object.freeze([...(allow ?? [])]),
    uses: Object.freeze(needs.map((use) => use.use)), of: Object.freeze(needs.map((use) => use.of)),
    ...(object === undefined ? {} : { object: objectFields(object) }),
    ...(readOnly === undefined ? {} : { readOnly }),
    ...(long === undefined ? {} : { long }),
    ...(raise === undefined ? {} : { raise: Object.freeze({ ...raise }) }),
    ...(onWrapError === undefined ? {} : { onWrapError }),
    ...(renamedFrom === undefined ? {} : { renamedFrom: frozenCopy(renamedFrom) }),
    on: (bind: NonNullable<NeedUse["on"]>) => useOf(source, { id, on: bind }),
    handle: verb("handle"), collect: verb("collect"), check: verb("check"), wrap: verb("wrap"), observe: verb("observe"), replace: verb("replace"),
  }
  return described(source)
}

/** A data-only, independently evaluated advisory result from a selected contribution. */
export type CollectionEntry<O> =
  | { readonly source: string; readonly status: "finding"; readonly value: O }
  | { readonly source: string; readonly status: "empty" | "denied" | "failed" | "invalid" | "timeout" | "unavailable" }

/** The owner controls the schemas and order; the Host supplies the source identity. */
export type Collection<I, O, Id extends string = string> = {
  readonly op: Id
  readonly in?: I
  readonly out?: readonly CollectionEntry<O>[]
  collect<C, N extends Need = never>(id: string, options: Uses<N> & {
    run: Load<{ readonly run: (input: Readonly<I>, ctx: C) => Promise<O | null> }>
  } & FitsRun<N, C>): DescribedContribution
}

export function defineCollect<const Id extends `${string}/${string}/${string}`, I extends TSchema, O extends TSchema>(
  id: Id, options: { readonly input: I; readonly output: O; readonly renamedFrom?: readonly `${string}/${string}/${string}`[] },
): Collection<Static<I>, Static<O>, Id> {
  const source = {
    kind: "operation" as const, id, op: id, input: options.input, output: options.output,
    allow: Object.freeze(["collect"]), uses: Object.freeze([]), of: Object.freeze([]), readOnly: true,
    ...(options.renamedFrom === undefined ? {} : { renamedFrom: frozenCopy(options.renamedFrom) }),
    collect: (name: string, { uses, run }: Options) =>
      contribution({ action: "collect", target: id, name, uses: usesOf(uses), refs: [source], load: run }),
  }
  return described<Collection<Static<I>, Static<O>, Id>>(source)
}
