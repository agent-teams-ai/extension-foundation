import type { Static, TSchema } from "typebox";
import type { Target, Field, AnyCap, AnyOp, Need, Needs } from "./capabilities.ts";
import type { Ctx } from "./context.ts";
import type { Load, Desc } from "./descriptors.ts";
import type { FitsRun, Uses } from "./places.ts";
// --- operations
export type Verdict = true | { readonly refuse: string }
type OpAllow = "handle" | "check" | "wrap" | "observe" | "replace"
type Verbs<I, O, A extends OpAllow> =
  & ("check" extends A ? { check<C, N extends Need = never>(id: string, o: Uses<N> & { run: Load<{ run(input: Readonly<I>, ctx: C): Promise<Verdict> }> } & FitsRun<N, C>): Desc } : {})
  & ("wrap" extends A ? { wrap<C, N extends Need = never>(id: string, o: Uses<N> & { run: Load<{ run(input: Readonly<I>, next: (input: I) => Promise<O>, ctx: C): Promise<O> }> } & FitsRun<N, C>): Desc } : {})
  & ("observe" extends A ? { observe<C, N extends Need = never>(id: string, o: Uses<N> & { run: Load<{ run(done: { readonly input: Readonly<I>; readonly output: Readonly<O> }, ctx: C): Promise<void> }> } & FitsRun<N, C>): Desc } : {})
  & ("replace" extends A ? { replace<C, N extends Need = never>(id: string, o: Uses<N> & { run: Load<{ run(input: Readonly<I>, ctx: C): Promise<O> }> } & FitsRun<N, C>): Desc } : {})
type HandleUses<U, N extends Need> = [U] extends [never] ? { uses?: Needs<N> } : { uses?: { "remove uses: the operation declares them": never } }
type FitsHandle<Id extends string, U, N extends Need, C> = [U] extends [never] ? FitsRun<N, C> : [Ctx<{ operation: { readonly op: Id; readonly u?: U } }>] extends [C] ? unknown : { "the file expects a need missing in the operation": never }
type OpOn<Id extends string, I, O, Obj extends string> = [Exclude<Obj, "none">] extends [never] ? {} : { readonly object?: Obj; readonly on: (bind: Record<Exclude<Obj, "none">, Target> | "every") => BoundOp<Id, I, O> }
export interface BoundOp<Id extends string, I, O> { readonly op: Id; readonly in?: I; readonly out?: O; readonly bound: true }
export type Operation<I, O, A extends OpAllow, Id extends string = string, U = never, Obj extends string = never> = { readonly u?: U; readonly op: Id; readonly in?: I; readonly out?: O; handle<C, N extends Need = never>(name: string, o: HandleUses<U, N> & { run: Load<{ run(input: Readonly<I>, ctx: C): Promise<O> }> } & FitsHandle<Id, U, N, C>): Desc } & OpOn<Id, I, O, Obj> & Verbs<I, O, A>
export type In<T> = T extends { readonly in?: infer I } ? Readonly<NonNullable<I>> : never
export type Out<T> = T extends { readonly out?: infer O } ? NonNullable<O> : never
export type Next<T> = (input: In<T>) => Promise<Out<T>>
export type Done<T> = { readonly input: In<T>; readonly output: Readonly<Out<T>> }
type ObjectRule<U> = U extends { readonly on: (bind: any) => unknown; readonly object?: infer Obj } ? ([Exclude<Obj, undefined | "none">] extends [never] ? unknown : { "this need has an object: add .on(...)": never }) : unknown
type RequestRule<A, Obj> = "handle" extends A ? [Obj] extends [never] ? { "a request states object: a field of the input or none": never } : unknown : unknown
export declare const defineOperation: <const Id extends `${string}/${string}/${string}`, I extends TSchema, O extends TSchema, const A extends OpAllow = never, const U extends AnyCap | AnyOp = never, const Obj extends Field<Static<I>> | "none" = never>(id: Id, o: { input: I; output: O; allow?: readonly A[]; uses?: readonly (U & ObjectRule<U>)[]; object?: Obj; readOnly?: true; long?: true; raise?: { effect?: "change" | "send" | "run"; importance?: "important" }; onWrapError?: "stop" } & RequestRule<A, Obj>) => Operation<Static<I>, Static<O>, A, Id, U, Obj>
