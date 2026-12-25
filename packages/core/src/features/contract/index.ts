import type { Static, TSchema, TUnsafe } from "typebox"
type Load<T> = () => Promise<T>
type Desc = { readonly desc: string }
// --- capabilities and needs
export interface Ready<P extends string, N extends string, I, O> { readonly ready: true; readonly p: P; readonly n: N; readonly io?: (i: I) => O }
type Target = string | { setting: string }
type OnField<Obj extends string, R> = [Obj] extends [never] ? (bind: "every") => R : (bind: Record<Obj, Target> | "every") => R
export interface Cap<P extends string, N extends string, I, O, Obj extends string> extends Ready<P, N, I, O> { readonly object?: Obj; with(o: { optional?: boolean; why?: string }): Ready<P, N, I, O>; readonly on: OnField<Obj, Bound<P, N, I, O>> }
export interface Bound<P extends string, N extends string, I, O> extends Ready<P, N, I, O> { readonly bound: true }
type NeedsObject = { readonly object?: string; readonly bound?: never }
// --- objects that a capability touches; `id` and `revision` name fields of the input or of one output row
export interface ObjectRef<Id extends string, Rev extends string = never> { readonly id?: Id; readonly revision?: Rev }
// an ID of several parts names all its fields, in order
export declare const defineObject: (type: `${string}/${string}`) => { from<const Id extends string, const Rev extends string = never>(map: { id: Id | readonly [Id, ...Id[]]; revision?: Rev }): ObjectRef<Id, Rev> }
type Row<T> = T extends { readonly items: readonly (infer R)[] } ? R : T extends { readonly visible: readonly (infer R)[] } ? R : T
type Field<T> = keyof T & string
type PartOf<Id, K extends "p" | "n"> = Id extends `${string}/${infer P}.${infer N}` ? (K extends "p" ? P : N) : never
export declare const defineCapability: <const Id extends `${string}/${string}.${string}`, I extends TSchema, O extends TSchema, const Obj extends Field<Static<I>> = never, const Rev extends Field<Static<I>> = never>(id: Id, o: { input: I; output: O; effect: "read" | "change" | "send" | "run"; object?: ObjectRef<Obj, Rev>; returns?: ObjectRef<NoInfer<Field<Row<Static<O>>>>, NoInfer<Field<Row<Static<O>>>>> }) => Cap<PartOf<Id, "p">, PartOf<Id, "n">, Static<I>, Static<O>, Obj>
export type Listed<T> = { readonly complete: true; readonly items: readonly T[] } | { readonly complete: false; readonly visible: readonly T[] }
export declare const listed: <T extends TSchema>(item: T) => TUnsafe<Listed<Static<T>>>
type AnyCap = Ready<string, string, any, any>
type AnyOp = { readonly op: string; readonly in?: any; readonly out?: any }
// a capability of the platform is called by its bare name: ctx.notify
export interface Platform<N extends string, I, O> extends Ready<"", N, I, O> { readonly platform: true }
export declare const notify: Platform<"notify", { to: "me" | "everyone"; title: string; open?: { readonly input?: unknown } }, void>
type PlatformApi<C extends AnyCap> = { readonly [K in Extract<C, { platform: true }> as K["n"]]: K extends Ready<any, any, infer I, infer O> ? (i: I) => Promise<O> : never }
type Need = AnyCap | AnyOp
export interface Needs<C extends Need> { readonly c?: C }
export declare const defineNeeds: <const C extends readonly Need[]>(...n: C) => Needs<C[number]>
type Api<C extends AnyCap> = PlatformApi<C> & { readonly [P in Exclude<C["p"], "">]: { readonly [K in Extract<C, { p: P }> as K["n"]]: K extends Ready<any, any, infer I, infer O> ? (i: I) => Promise<O> : never } }
// --- state: the only data a plugin keeps
export interface State<K, V> { readonly k?: (k: K) => void; readonly v?: V }
type KeyArg<K> = [K] extends [void] ? [] : [key: K]
type Whose<F extends string> = { for?: "person" | "everyone"; object?: never } | { for: "object"; object: ObjectRef<F> }
type StateBase<V extends TSchema> = { value: V; initial: Static<V>; keep?: "always" | "session"; allow?: readonly "read"[] }
export declare const defineState: {
  <V extends TSchema>(id: `${string}/${string}/${string}`, o: StateBase<V> & { key?: never; for?: "person" | "everyone"; object?: never }): State<void, Static<V>>
  <K extends TSchema, V extends TSchema>(id: `${string}/${string}/${string}`, o: StateBase<V> & { key: K } & Whose<Field<Static<K>>>): State<Static<K>, Static<V>>
}
// --- settings and secrets
export interface Secret { readonly secret: true }
export declare const secret: (o: { title: string; sendTo: readonly (string | { setting: string })[]; for?: "person" | "everyone" }) => Secret
export interface SettingValue<V> { readonly setting: true; readonly v?: V }
export declare const setting: <S extends TSchema>(schema: S, o: { title: string; default: Static<S>; for?: "person" | "everyone" }) => SettingValue<Static<S>>
export interface Settings<S> { readonly s?: S }
export declare const defineSettings: <const S extends Record<string, Secret | SettingValue<any>>>(s: S) => Settings<S>
export type SecretHeader = { readonly secret: Secret; readonly prefix?: string }
// --- context
export interface MinimalSignal {
  readonly aborted: boolean
  addEventListener(type: "abort", listener: () => void, options?: { once?: boolean }): void
  removeEventListener(type: "abort", listener: () => void): void
}
export type Signal = typeof globalThis extends { AbortSignal: { prototype: infer T } } ? T : MinimalSignal
type FromPage<Name extends string> = typeof globalThis extends Record<Name, { prototype: infer T }> ? T : unknown
export type PageElement = FromPage<"HTMLElement">
export type PageRoot = FromPage<"ShadowRoot"> | FromPage<"Document">
export interface Ui { readonly root: PageRoot; readonly styles: PageElement; readonly overlay: PageElement; place<I>(element: PageElement, place: Place<I, any>, input: I): () => void }
type Bare<T> = T extends AnyOp ? { readonly op: T["op"]; readonly in?: T["in"]; readonly out?: T["out"] } : never
export interface Prepared { readonly prepared: string }
type Calls<C> = { prepare<O extends Bare<C>>(operation: O, input: In<O>): Prepared; readonly can: { readonly [K in Extract<C, AnyOp> as K["op"]]: true }; call<O extends Bare<C>>(operation: O, input: In<O>): Promise<Out<O>> }
type OpNeeds<T> = T extends { operation: { readonly u?: infer U } } ? Api<Extract<NonNullable<U>, AnyCap>> & Calls<NonNullable<U>> : {}
type NeedsOf<T> = T extends { needs: Needs<infer C> } ? Api<Extract<C, AnyCap>> & Calls<C> : {}
type InputOf<T> = T extends { place: Place<infer I, any> } ? { readonly input: Readonly<I> } : T extends { input: infer S extends TSchema } ? { readonly input: Readonly<Static<S>> } : {}
type SettingOf<T> = T extends Secret ? Secret : T extends SettingValue<infer V> ? V : never
type SettingsOf<T> = T extends { settings: Settings<infer S> } ? { readonly settings: { readonly [K in keyof S]: SettingOf<S[K]> } } : {}
export type Ctx<T extends { needs?: Needs<any>; place?: Place<any, any>; operation?: AnyOp; input?: TSchema; settings?: Settings<unknown> }> = SettingsOf<T> & OpNeeds<T> & NeedsOf<T> & InputOf<T> & (T extends { place: any } | { input: any } ? { readonly ui: Ui; state<K, V>(s: State<K, V>, ...key: KeyArg<K>): { read(): V; watch(listener: () => void): () => void } } : { state<K, V>(s: State<K, V>, ...key: KeyArg<K>): { read(): Promise<V>; set(value: V): Promise<void>; update(next: (current: V) => V): Promise<V> } }) & { readonly signal: Signal }
// --- places and items
// `input` of a contribution: a field of the view's input <- a field of the place's input
type InputMap<I> = { readonly [field: string]: keyof I & string }
type Mapped<I, M> = M extends InputMap<I> ? { readonly [K in keyof M]: I[M[K] & keyof I] } : I
type Fits<I, N extends Need, C> = [Ctx<{ needs: Needs<N>; place: Place<I, any> }>] extends [C] ? unknown : { "the file expects another input (map it with input) or a need missing in uses": never }
type FitsRun<N extends Need, C> = [Ctx<{ needs: Needs<N> }>] extends [C] ? unknown : { "the file expects a need missing in uses": never }
type View<C> = { mount(element: PageElement, ctx: C): unknown } | { default(props: { ctx: C }): object | null }
type Uses<N extends Need> = { uses?: Needs<N> }
type ItemAllow = "change" | "replace"
export interface Place<I, F> { readonly input?: I; readonly fields?: F
  add<C, N extends Need = never, const M extends InputMap<I> | undefined = undefined>(id: string | { readonly itemOf: I }, o: F & Uses<N> & { view: Load<View<C>>; input?: M } & Fits<Mapped<I, M>, N, C>): Desc }
export type Item<I, F, A extends ItemAllow> = { readonly itemOf: I } & ("change" extends A ? { change(id: string, fields: Partial<F>): Desc } : {}) & ("replace" extends A ? { replace<C, N extends Need = never>(id: string, o: Uses<N> & { view: Load<View<C>> } & Fits<I, N, C>): Desc } : {})
export interface Kind<F> { readonly kind?: F; readonly name: string }
export declare const tab: Kind<{ title: string; icon?: string }>
export declare const menuAction: Kind<{ title: string }>
export declare const definePoint: <F, I extends TSchema>(id: `${string}/${string}/${string}`, o: { kind: Kind<F>; input: I }) => Place<Static<I>, F>
export declare const defineItem: <I, F, const A extends ItemAllow>(p: Place<I, F>, id: `${string}/${string}/${string}`, o: { allow: readonly A[] }) => Item<I, F, A>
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
// --- events: they only inform
export type Emitted<D> = { readonly id: string; readonly data: Readonly<D> }
export interface Event<D> { readonly data?: D
  observe<C, N extends Need = never>(id: string, o: Uses<N> & { run: Load<{ run(event: Emitted<D>, ctx: C): Promise<void> }> } & FitsRun<N, C>): Desc }
export declare const defineEvent: <I extends TSchema, const Obj extends Field<Static<I>> = never>(id: `${string}/${string}`, o: { data: I; object?: ObjectRef<Obj> }) => Event<Static<I>>
export interface Host { emit<D>(event: Event<D>, data: NoInfer<D>, o: { eventId: string; subject: string }): Promise<void> }
// --- platform place for commands of the palette or a chat
export declare const commands: { add<O extends AnyOp>(id: string, o: { title: string; run: O; uses?: { "remove uses: run is the declared need": never }; suggestKey?: string }): Desc }
// --- platform place for background work
export declare const schedule: { add<C, N extends Need = never>(id: string, o: Uses<N> & FitsRun<N, C> & { every: `${number}${"m" | "h" | "d"}`; run: Load<{ run(ctx: C): Promise<void> }> }): Desc }
export interface Logic<P = unknown> { readonly logic: true; readonly parts: P }
export declare const defineLogic: <const P extends Record<string, State<any, any> | { readonly op: string }>>(parts: P) => Logic<P>
export interface Plugin { readonly kind: "plugin"; readonly id: `${string}/${string}`; readonly logic?: Logic; readonly contributes: readonly Desc[] }
export declare const definePlugin: (o: { id: `${string}/${string}`; logic?: Logic; settings?: Settings<any>; contributes: readonly Desc[] }) => Plugin
