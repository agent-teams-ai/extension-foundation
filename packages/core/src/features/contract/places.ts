import type { Static, TSchema } from "typebox";
import type { Need, Needs } from "./capabilities.ts";
import type { PageElement, Ctx } from "./context.ts";
import type { Load, Desc } from "./descriptors.ts";
// --- places and items
// `input` of a contribution: a field of the view's input <- a field of the place's input
type InputMap<I> = { readonly [field: string]: keyof I & string }
type Mapped<I, M> = M extends InputMap<I> ? { readonly [K in keyof M]: I[M[K] & keyof I] } : I
type Fits<I, N extends Need, C> = [Ctx<{ needs: Needs<N>; place: Place<I, any> }>] extends [C] ? unknown : { "the file expects another input (map it with input) or a need missing in uses": never }
export type FitsRun<N extends Need, C> = [Ctx<{ needs: Needs<N> }>] extends [C] ? unknown : { "the file expects a need missing in uses": never }
type View<C> = { mount(element: PageElement, ctx: C): unknown } | { default(props: { ctx: C }): object | null }
export type Uses<N extends Need> = { uses?: Needs<N> }
type ItemAllow = "change" | "replace"
export interface Place<I, F> { readonly input?: I; readonly fields?: F
  add<C, N extends Need = never, const M extends InputMap<I> | undefined = undefined>(id: string | { readonly itemOf: I }, o: F & Uses<N> & { view: Load<View<C>>; input?: M } & Fits<Mapped<I, M>, N, C>): Desc }
export type Item<I, F, A extends ItemAllow> = { readonly itemOf: I } & ("change" extends A ? { change(id: string, fields: Partial<F>): Desc } : {}) & ("replace" extends A ? { replace<C, N extends Need = never>(id: string, o: Uses<N> & { view: Load<View<C>> } & Fits<I, N, C>): Desc } : {})
export interface Kind<F> { readonly kind?: F; readonly name: string }
export declare const tab: Kind<{ title: string; icon?: string }>
export declare const menuAction: Kind<{ title: string }>
export declare const definePoint: <F, I extends TSchema>(id: `${string}/${string}/${string}`, o: { kind: Kind<F>; input: I }) => Place<Static<I>, F>
export declare const defineItem: <I, F, const A extends ItemAllow>(p: Place<I, F>, id: `${string}/${string}/${string}`, o: { allow: readonly A[] }) => Item<I, F, A>
