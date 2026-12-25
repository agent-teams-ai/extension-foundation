import type { Static, TSchema } from "typebox";
import type { Need, Needs } from "./capabilities.ts";
import type { PageElement, Ctx } from "./context.ts";
import { contribution } from "./contributions.ts";
import type { Options } from "./contributions.ts";
import { described, idOf, usesOf } from "./descriptors.ts";
import type { Load, DescribedContribution } from "./descriptors.ts";
const shortName = (id: string): string => id.slice(id.lastIndexOf("/") + 1)
const link = (target: string) => (input: unknown): Link => Object.freeze({ target, input })
// --- places and items
// `input` of a contribution: a field of the view's input <- a field of the place's input
export type InputMap<I> = { readonly [field: string]: keyof I & string }
export type Mapped<I, M> = M extends InputMap<I> ? { readonly [K in keyof M]: I[M[K] & keyof I] } : I
export type Fits<I, N extends Need, C> = [Ctx<{ needs: Needs<N>; place: Place<I, any> }>] extends [C] ? unknown : { "the file expects another input (map it with input) or a need missing in uses": never }
export type FitsRun<N extends Need, C> = [Ctx<{ needs: Needs<N> }>] extends [C] ? unknown : { "the file expects a need missing in uses": never }
export type View<C> = { readonly mount: (element: PageElement, ctx: C) => unknown } | { readonly default: (props: { ctx: C }) => object | null }
/** Plain data that opens a place or an item with one input. */
export interface Link { readonly target: string; readonly input: unknown }
export type Uses<N extends Need> = { uses?: Needs<N> }
export type ItemAllow = "change" | "replace"
export interface Place<I, F> { readonly input?: I; readonly fields?: F
  link(input: I): Link
  add<C, N extends Need = never, const M extends InputMap<I> | undefined = undefined>(id: string | { readonly itemOf: I }, o: F & Uses<N> & { view: Load<View<C>>; input?: M } & Fits<Mapped<I, M>, N, C>): DescribedContribution }
export type Item<I, F, A extends ItemAllow> = { readonly itemOf: I; link(input: I): Link } & ("change" extends A ? { change(id: string, fields: Partial<F>): DescribedContribution } : {}) & ("replace" extends A ? { replace<C, N extends Need = never>(id: string, o: Uses<N> & { view: Load<View<C>> } & Fits<I, N, C>): DescribedContribution } : {})
const placeOf = (item: unknown): unknown => (typeof item === "object" && item !== null && "on" in item ? item.on : undefined)
export interface Kind<F> { readonly kind?: F; readonly name: string }
export const tab: Kind<{ title: string; icon?: string }> = Object.freeze({ name: "tab" })
export const menuAction: Kind<{ title: string }> = Object.freeze({ name: "menu-action" })
export const definePoint: <F, I extends TSchema>(id: `${string}/${string}/${string}`, o: { kind: Kind<F>; input: I }) => Place<Static<I>, F> = (id, { kind, input }) => {
  const source: object = {
    kind: "place", id, place: kind.name, input, link: link(id),
    add: (item: unknown, options: Options) => {
      const { uses, view, input: mapping, ...fields } = options
      if (typeof item !== "string" && placeOf(item) !== id) {
        throw new TypeError(`item "${idOf(item)}" belongs to another place than "${id}"`)
      }
      const name = typeof item === "string" ? item : shortName(idOf(item))
      return contribution({ action: "add", target: id, name, fields, uses: usesOf(uses), refs: [source, item], view, input: mapping })
    },
  }
  return described(source)
}
export const defineItem: <I, F, const A extends ItemAllow>(p: Place<I, F>, id: `${string}/${string}/${string}`, o: { allow: readonly A[] }) => Item<I, F, A> = (place, id, { allow }) => {
  const source: object = {
    kind: "item", id, on: idOf(place), allow: Object.freeze([...allow]), link: link(id),
    change: (name: string, fields: Options) => contribution({ action: "change", target: id, name, fields, refs: [source] }),
    replace: (name: string, { uses, view }: Options) => contribution({ action: "replace", target: id, name, uses: usesOf(uses), refs: [source], view }),
  }
  return described(source)
}
