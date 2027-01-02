import type { Static, TSchema } from "typebox";
import type { AnyCap, AnyOp, AnyReadable, Needs, Api } from "./capabilities.ts";
import type { In, Out } from "./operations.ts";
import type { Place } from "./places.ts";
import type { Secret, SettingValue, Settings, SettingsContract } from "./settings.ts";
import type { ReadonlyViewState } from "./view-state.ts";
import type { State, ReadableState, KeyArg } from "./state.ts";
import type { ThemeSource } from "./theme.ts";
// --- context
export interface MinimalSignal {
  readonly aborted: boolean
  addEventListener(type: "abort", listener: () => void, options?: { once?: boolean }): void
  removeEventListener(type: "abort", listener: () => void): void
}
export type Signal = typeof globalThis extends { AbortSignal: { prototype: infer T } } ? T : MinimalSignal
export type FromPage<Name extends string> = typeof globalThis extends Record<Name, { prototype: infer T }> ? T : unknown
export type PageElement = FromPage<"HTMLElement">
export type PageRoot = FromPage<"ShadowRoot"> | FromPage<"Document">
export interface UiOpened { readonly close: () => void; readonly closed: Promise<void> }
export interface UiOpen<I> { readonly as: "window" | "menu" | "panel"; readonly input: I; readonly near?: PageElement }
export interface Ui { readonly theme: ThemeSource; readonly root: PageRoot; readonly styles: PageElement; readonly overlay: PageElement; place<I>(element: PageElement, place: Place<I, any>, input: I): () => void
  open<I>(place: Place<I, { readonly title: string }>, options: UiOpen<I>): UiOpened
  readonly content?: PageElement }
export type Bare<T> = T extends AnyOp ? { readonly op: T["op"]; readonly in?: T["in"]; readonly out?: T["out"] } : never
export interface Prepared { readonly prepared: string }
export type Calls<C> = { prepare<O extends Bare<C>>(operation: O, input: In<O>): Prepared; readonly can: { readonly [K in Extract<C, AnyOp> as K["op"]]: true } & { readonly [K in Reads<C>]: true }; call<O extends Bare<C>>(operation: O, input: In<O>): Promise<Out<O>> }
export type OpNeeds<T> = T extends { operation: { readonly u?: infer U } } ? Api<Extract<NonNullable<U>, AnyCap>> & Calls<NonNullable<U>> : {}
export type NeedsOf<T> = T extends { needs: Needs<infer C> } ? Api<Extract<C, AnyCap>> & Calls<C> : {}
export type Reads<C> = Extract<C, AnyReadable>["st"]
export type ReadInRun<C> = [Reads<C>] extends [never] ? {} : { state<K, V, Id extends Reads<C>>(s: ReadableState<K, V, Id>, ...key: KeyArg<K>): { read(): Promise<V> } }
export type ReadInView<C> = [Reads<C>] extends [never] ? {} : { state<K, V, Id extends Reads<C>>(s: ReadableState<K, V, Id>, ...key: KeyArg<K>): ReadonlyViewState<V> }
export type NeedUnion<T> = (T extends { needs: Needs<infer C> } ? C : never) | (T extends { operation: { readonly u?: infer U } } ? NonNullable<U> : never)
export type InputOf<T> = T extends { place: Place<infer I, any> } ? { readonly input: Readonly<I> } : T extends { input: infer S extends TSchema } ? { readonly input: Readonly<Static<S>> } : {}
export type SettingOf<T> = T extends Secret ? Secret : T extends SettingValue<infer V> ? V : never
export type SettingsOf<T> = T extends { settings: Settings<infer S> } ? { readonly settings: { readonly [K in keyof S]: SettingOf<S[K]> } } : {}
export type NeededSettings<C> = [Extract<C, Settings<any> | SettingsContract<any>>] extends [never] ? {}
  : C extends Settings<infer S> | SettingsContract<infer S> ? { readonly settings: { readonly [K in keyof S]: SettingOf<S[K]> } } : never
export type Ctx<T extends { needs?: Needs<any>; place?: Place<any, any>; operation?: AnyOp; input?: TSchema; settings?: Settings<unknown> }> = SettingsOf<T> & NeededSettings<NeedUnion<T>> & OpNeeds<T> & NeedsOf<T> & InputOf<T> & (T extends { place: any } | { input: any } ? { readonly ui: Ui; state<K, V>(s: State<K, V>, ...key: KeyArg<K>): ReadonlyViewState<V> } & ReadInView<NeedUnion<T>> : { state<K, V>(s: State<K, V>, ...key: KeyArg<K>): { read(): Promise<V>; set(value: V): Promise<void>; update(next: (current: V) => V): Promise<V> } } & ReadInRun<NeedUnion<T>>) & { readonly signal: Signal }
