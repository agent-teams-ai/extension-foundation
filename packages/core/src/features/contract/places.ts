import type { Static, TSchema } from "typebox";
import type { Need, Needs } from "./capabilities.ts";
import type { PageElement, Ctx } from "./context.ts";
import { contribution } from "./contributions.ts";
import type { Options } from "./contributions.ts";
import { described, idOf, usesOf } from "./descriptors.ts";
import type { Load, DescribedContribution } from "./descriptors.ts";
const shortName = (id: string): string => id.slice(id.lastIndexOf("/") + 1)
// --- places and items
// `input` of a contribution: a field of the view's input <- a field of the place's input
export type InputMap<I> = { readonly [field: string]: keyof I & string }
export type Mapped<I, M> = M extends InputMap<I> ? { readonly [K in keyof M]: I[M[K] & keyof I] } : I
export type Fits<I, N extends Need, C> = [Ctx<{ needs: Needs<N>; place: Place<I, any> }>] extends [C] ? unknown : { "the file expects another input (map it with input) or a need missing in uses": never }
export type FitsRun<N extends Need, C> = [Ctx<{ needs: Needs<N> }>] extends [C] ? unknown : { "the file expects a need missing in uses": never }
export type View<C> = { mount(element: PageElement, ctx: C): unknown } | { default(props: { ctx: C }): object | null }
export type Uses<N extends Need> = { uses?: Needs<N> }
export type ItemAllow = "change" | "replace"
export interface Place<I, F> { readonly input?: I; readonly fields?: F
  add<C, N extends Need = never, const M extends InputMap<I> | undefined = undefined>(id: string | { readonly itemOf: I }, o: F & Uses<N> & { view: Load<View<C>>; input?: M } & Fits<Mapped<I, M>, N, C>): DescribedContribution }
export type Item<I, F, A extends ItemAllow> = { readonly itemOf: I } & ("change" extends A ? { change(id: string, fields: Partial<F>): DescribedContribution } : {}) & ("replace" extends A ? { replace<C, N extends Need = never>(id: string, o: Uses<N> & { view: Load<View<C>> } & Fits<I, N, C>): DescribedContribution } : {})
export interface Kind<F> { readonly kind?: F; readonly name: string }
export const tab: Kind<{ title: string; icon?: string }> = Object.freeze({ name: "tab" })
export const menuAction: Kind<{ title: string }> = Object.freeze({ name: "menu-action" })
export const definePoint: <F, I extends TSchema>(id: `${string}/${string}/${string}`, o: { kind: Kind<F>; input: I }) => Place<Static<I>, F> = (id, { kind, input }) => described({
  kind: "place", id, place: kind.name, input,
  add: (item: unknown, options: Options) => {
    const { uses, view, input: mapping, ...fields } = options
    const name = typeof item === "string" ? item : shortName(idOf(item))
    return contribution({ action: "add", target: id, name, fields, uses: usesOf(uses), view, input: mapping })
  },
})
export const defineItem: <I, F, const A extends ItemAllow>(p: Place<I, F>, id: `${string}/${string}/${string}`, o: { allow: readonly A[] }) => Item<I, F, A> = (place, id, { allow }) => described({
  kind: "item", id, on: idOf(place), allow: Object.freeze([...allow]),
  change: (name: string, fields: Options) => contribution({ action: "change", target: id, name, fields }),
  replace: (name: string, { uses, view }: Options) => contribution({ action: "replace", target: id, name, uses: usesOf(uses), view }),
})
