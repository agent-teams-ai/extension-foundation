import { Type } from "typebox";
import type { Static, TSchema, TUnsafe } from "typebox";
import { described, frozenCopy, markListed, toUse, useOf, withOptions } from "./descriptors.ts";
import type { Link } from "./places.ts";
import type { ReadableState } from "./state.ts";
import type { Settings, SettingsContract } from "./settings.ts";
import type { LimitedOptions, UseOptions } from "./descriptors.ts";
import type { Json, NeedUse } from "../manifest/index.ts";
// --- capabilities and needs
export interface Ready<P extends string, N extends string, I, O> { readonly ready: true; readonly p: P; readonly n: N; readonly io?: (i: I) => O }
/** An open-ended capability that still has no `only`: it is not a need yet. */
export interface Unlimited<P extends string, N extends string, I, O> { readonly ready: false; readonly p: P; readonly n: N; readonly io?: (i: I) => O }
export type Target = string | { setting: string }
export type OnField<Obj extends string, R> = [Obj] extends [never] ? (bind: "every") => R : (bind: Record<Obj, Target> | "every") => R
/** A limit of the owner's schema, where every text may instead come from a setting of the user. */
export type Limit<T> = T extends string ? T | { readonly setting: string } : T extends readonly (infer E)[] ? readonly Limit<E>[] : T extends object ? { readonly [K in keyof T]: Limit<T[K]> } : T
export interface Refinements<P extends string, N extends string, I, O, Obj extends string, L, Open extends boolean, B extends boolean> {
  readonly object?: Obj
  with(o: UseOptions & { readonly only: Limit<L> }): Cap<P, N, I, O, Obj, L, false, B>
  with(o: UseOptions & { readonly only?: never }): Cap<P, N, I, O, Obj, L, Open, B>
  readonly on: OnField<Obj, Cap<P, N, I, O, Obj, L, Open, true>>
}
export type Cap<P extends string, N extends string, I, O, Obj extends string, L = never, Open extends boolean = false, B extends boolean = false> =
  & (Open extends true ? Unlimited<P, N, I, O> : Ready<P, N, I, O>)
  & Refinements<P, N, I, O, Obj, L, Open, B>
  & (B extends true ? { readonly bound: true } : {})
export type Bound<P extends string, N extends string, I, O, Obj extends string = never, L = never, Open extends boolean = false> = Cap<P, N, I, O, Obj, L, Open, true>
const capability = <T>(fields: { readonly id: string; readonly [field: string]: unknown }): T => {
  const source = {
    kind: "capability" as const, ready: true, ...fields,
    on: (bind: NonNullable<NeedUse["on"]>) => useOf(source, { id: fields.id, on: bind }),
    with: (options: LimitedOptions) => useOf(source, withOptions({ id: fields.id }, options)),
  }
  return described<T>(source)
}
// --- objects that a capability touches; `id` and `revision` name fields of the input or of one output row
export interface ObjectRef<Id extends string, Rev extends string = never> { readonly id?: Id; readonly revision?: Rev }
// an ID of several parts names all its fields, in order
export const defineObject: (type: `${string}/${string}`) => { from<const Id extends string, const Rev extends string = never>(map: { id: Id | readonly [Id, ...Id[]]; revision?: Rev }): ObjectRef<Id, Rev> } = (type) => ({
  from: ({ id, revision }) => described({ kind: "object", type, id: Object.freeze(typeof id === "string" ? [id] : [...id]), ...(revision === undefined ? {} : { revision }) }),
})
export type Row<T> = T extends { readonly items: readonly (infer R)[] } ? R : T extends { readonly visible: readonly (infer R)[] } ? R : T
export type Field<T> = keyof T & string
export type PartOf<Id, K extends "p" | "n"> = Id extends `${string}/${infer P}.${infer N}` ? (K extends "p" ? P : N) : never
export type LimitOf<S extends TSchema> = [S] extends [never] ? never : Static<S>
export const defineCapability: <const Id extends `${string}/${string}.${string}`, I extends TSchema, O extends TSchema, const Obj extends Field<Static<I>> = never, const Rev extends Field<Static<I>> = never, S extends TSchema = never, const R extends boolean = false>(id: Id, o: { input: I; output: O; effect: "read" | "change" | "send" | "run"; object?: ObjectRef<Obj, Rev>; returns?: ObjectRef<NoInfer<Field<Row<Static<O>>>>, NoInfer<Field<Row<Static<O>>>>>; only?: { schema: S; required?: R }; renamedFrom?: readonly `${string}/${string}.${string}`[] }) => Cap<PartOf<Id, "p">, PartOf<Id, "n">, Static<I>, Static<O>, Obj, LimitOf<S>, R> = (id, { input, output, effect, object, returns, only, renamedFrom }) => {
  const [point = "", name = ""] = id.slice(id.lastIndexOf("/") + 1).split(".")
  return capability({
    id, p: point, n: name, input, output, effect,
    ...(object === undefined ? {} : { object }),
    ...(returns === undefined ? {} : { returns }),
    ...(only === undefined ? {} : { only: Object.freeze({ ...only }) }),
    ...(renamedFrom === undefined ? {} : { renamedFrom: frozenCopy(renamedFrom) }),
  })
}
export type Listed<T> = { readonly complete: true; readonly items: readonly T[] } | { readonly complete: false; readonly visible: readonly T[] }
export const listed: <T extends TSchema>(item: T) => TUnsafe<Listed<Static<T>>> = <T extends TSchema>(item: T) => markListed(Type.Unsafe<Listed<Static<T>>>(Type.Union([
  Type.Object({ complete: Type.Literal(true), items: Type.Array(item) }),
  Type.Object({ complete: Type.Literal(false), visible: Type.Array(item) }),
])))
export type AnyCap = Ready<string, string, any, any>
export type AnyOp = { readonly op: string; readonly in?: any; readonly out?: any }
// a capability of the platform is called by its bare name: ctx.notify
export interface Platform<N extends string, I, O> extends Ready<"", N, I, O> { readonly platform: true }
export const notify: Platform<"notify", { to: "me" | "everyone"; title: string; open?: Link }, void> = capability({
  id: "host/notify", p: "", n: "notify", platform: true, effect: "send",
  input: Type.Object({ to: Type.Union([Type.Literal("me"), Type.Literal("everyone")]), title: Type.String(), open: Type.Optional(Type.Object({ target: Type.String(), input: Type.Unsafe<Json>({}) })) }),
  output: Type.Null(),
})
export type PlatformApi<C extends AnyCap> = { readonly [K in Extract<C, { platform: true }> as K["n"]]: K extends Ready<any, any, infer I, infer O> ? (i: I) => Promise<O> : never }
export type AnyReadable = ReadableState<any, any>
export type Need = AnyCap | AnyOp | AnyReadable | Settings<any> | SettingsContract<any>
export interface Needs<C extends Need> { readonly c?: C }
export const defineNeeds: <const C extends readonly Need[]>(...n: C) => Needs<C[number]> = (...needs) => {
  const uses = needs.map(toUse)
  return described({ kind: "needs", uses: Object.freeze(uses.map((use) => use.use)), of: Object.freeze(uses.map((use) => use.of)) })
}
export type Api<C extends AnyCap> = PlatformApi<C> & { readonly [P in Exclude<C["p"], "">]: { readonly [K in Extract<C, { p: P }> as K["n"]]: K extends Ready<any, any, infer I, infer O> ? (i: I) => Promise<O> : never } }
