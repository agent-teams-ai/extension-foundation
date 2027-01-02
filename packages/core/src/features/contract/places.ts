import type { Static, TSchema } from "typebox";
import type { AnyOp, Need, Needs } from "./capabilities.ts";
import type { PageElement, Ctx } from "./context.ts";
import { contribution } from "./contributions.ts";
import type { Options } from "./contributions.ts";
import { described, frozenCopy, idOf, toUse, usesOf } from "./descriptors.ts";
import type { In } from "./operations.ts";
import type { Load, DescribedContribution, DescribedView } from "./descriptors.ts";
const shortName = (id: string): string => id.slice(id.lastIndexOf("/") + 1)
const link = (target: string) => (input: unknown): Link => Object.freeze({ target, input })
// --- places and items
// `input` of a contribution: a field of the view's input <- a field of the place's input
export type InputMap<I> = { readonly [field: string]: keyof I & string }
export type Mapped<I, M> = M extends InputMap<I> ? { readonly [K in keyof M]: I[M[K] & keyof I] } : I
export type Fits<I, N extends Need, C> = [Ctx<{ needs: Needs<N>; place: Place<I, any> }>] extends [C] ? unknown : { "the file expects another input (map it with input) or a need missing in uses": never }
export type FitsRun<N extends Need, C> = [Ctx<{ needs: Needs<N> }>] extends [C] ? unknown : { "the file expects a need missing in uses": never }
export type View<C> = { readonly mount: (element: PageElement, ctx: C) => unknown } | { readonly default: (props: { ctx: C }) => object | null }
export type Styles = DescribedView["styles"]
export type ViewEntry<C> = Load<View<C>> | { readonly load: Load<View<C>>; readonly styles?: Styles; readonly components?: readonly { readonly kind: string }[] }
/** One view, or several with the best one first. */
export type Views<C> = ViewEntry<C> | readonly [ViewEntry<C>, ...ViewEntry<C>[]]
/** Plain data that opens a place or an item with one input. */
export interface Link { readonly target: string; readonly input: unknown }
export type Uses<N extends Need> = { uses?: Needs<N> }
export type ItemAllow = "change" | "replace"
export interface Place<I, F> { readonly action?: never; readonly input?: I; readonly fields?: F
  link(input: I): Link
  add<C, N extends Need = never, const M extends InputMap<I> | undefined = undefined>(id: string | { readonly itemOf: I }, o: F & Uses<N> & { view: Views<C>; input?: M } & Fits<Mapped<I, M>, N, C>): DescribedContribution }
export type Item<I, F, A extends ItemAllow> = { readonly itemOf: I; link(input: I): Link } & ("change" extends A ? { change(id: string, fields: Partial<F>): DescribedContribution } : {}) & ("replace" extends A ? { replace<C, N extends Need = never>(id: string, o: Uses<N> & { view: Views<C> } & Fits<I, N, C>): DescribedContribution } : {})
const placeOf = (item: unknown): unknown => (typeof item === "object" && item !== null && "on" in item ? item.on : undefined)
export interface Kind<F> { readonly kind?: F; readonly name: string }
export const tab: Kind<{ title: string; icon?: string }> = Object.freeze({ name: "tab" })
export interface ActionKind<F> extends Kind<F> { readonly action: true }
export type IncompatibleInput<I, O extends AnyOp> = I extends unknown ? { [K in keyof I]: K extends keyof In<O> ? I[K] extends In<O>[K] ? never : K : K }[keyof I] : never
export type FitsInput<I, O extends AnyOp> = [IncompatibleInput<I, O>] extends [never] ? unknown : { "the action input has a field absent from or incompatible with the operation": never }
export interface ActionPlace<I, F> {
  readonly action: true; readonly input?: I; readonly fields?: F
  readonly link: (input: I) => Link
  readonly add: <O extends AnyOp, const M extends InputMap<I> | undefined = undefined>(id: string, options: F & { run: O; input?: M; view?: never; uses?: never } & FitsInput<Mapped<I, M>, O>) => DescribedContribution
}
export const menuAction: ActionKind<{ title: string; icon?: string }> = Object.freeze({ name: "menu-action", action: true })
export const page: Kind<{ title: string; icon?: string; path?: string }> = Object.freeze({ name: "page" })
export const settingsSection: Kind<{ title: string }> = Object.freeze({ name: "settings-section" })
export const widget: Kind<{ title: string }> = Object.freeze({ name: "widget" })
export const panel: Kind<{ title: string; icon?: string }> = Object.freeze({ name: "panel" })
export const windowKind: Kind<{ title: string }> = Object.freeze({ name: "window" })
export type At = "before" | "after" | "around" | "instead"
/** A point next to an element of the application, which lists the ways a plugin may stand there. */
export interface SpotKind extends Kind<{ at: At }> { readonly spot: true }
export const spot: SpotKind = Object.freeze({ name: "spot", spot: true })
export type PointId = `${string}/${string}/${string}`
export interface PointOptions { readonly renamedFrom?: readonly PointId[] }
export function definePoint<F, I extends TSchema>(id: PointId, o: PointOptions & { kind: ActionKind<F>; input: I; at?: never }): ActionPlace<Static<I>, F>
export function definePoint<I extends TSchema, const A extends At>(id: PointId, o: PointOptions & { kind: SpotKind; input: I; at: readonly A[] }): Place<Static<I>, { at: A }>
export function definePoint<F, I extends TSchema>(id: PointId, o: PointOptions & { kind: Kind<F> & { readonly spot?: never; readonly action?: never }; input: I; at?: never }): Place<Static<I>, F>
export function definePoint(id: PointId, { kind, input, at, renamedFrom }: PointOptions & { kind: Kind<unknown>; input: TSchema; at?: readonly At[] }): unknown {
  if (at !== undefined && (at.length === 0 || new Set(at).size !== at.length)) {
    throw new TypeError(`point "${id}": at lists at least one way, each once`)
  }
  const source: object = {
    kind: "place", id, place: kind.name, input, link: link(id),
    ...("action" in kind && kind.action === true ? { action: true } : {}),
    ...(at === undefined ? {} : { at: frozenCopy(at) }),
    ...(renamedFrom === undefined ? {} : { renamedFrom: frozenCopy(renamedFrom) }),
    add: (item: unknown, options: Options) => {
      const { uses, view, input: mapping, ...fields } = options
      if (kind.name === "page" && fields.path !== undefined && (typeof fields.path !== "string" || !/^[a-z0-9-]{1,64}$/u.test(fields.path))) {
        throw new TypeError("page path expects 1-64 lower-case letters, digits or hyphens")
      }
      if ("action" in kind && kind.action === true) {
        if (typeof item !== "string" || view !== undefined || uses !== undefined) {
          throw new TypeError("an action has a run operation and no view or uses")
        }
        const { run, ...metadata } = fields
        const use = toUse(run)
        return contribution({ action: "add", target: id, name: item, fields: { ...metadata, run: use.use.id }, uses: [use], refs: [source], input: mapping })
      }
      if (typeof item !== "string" && placeOf(item) !== id) {
        throw new TypeError(`item "${idOf(item)}" belongs to another place than "${id}"`)
      }
      const name = typeof item === "string" ? item : shortName(idOf(item))
      return contribution({ action: "add", target: id, name, fields, uses: usesOf(uses), refs: [source, item], view, input: mapping })
    },
  }
  return described(source)
}
export const defineItem: <I, F, const A extends ItemAllow>(p: Place<I, F>, id: `${string}/${string}/${string}`, o: { allow: readonly A[]; renamedFrom?: readonly `${string}/${string}/${string}`[] }) => Item<I, F, A> = (place, id, { allow, renamedFrom }) => {
  const source: object = {
    kind: "item", id, on: idOf(place), of: place, allow: Object.freeze([...allow]), link: link(id),
    ...(renamedFrom === undefined ? {} : { renamedFrom: frozenCopy(renamedFrom) }),
    change: (name: string, fields: Options) => contribution({ action: "change", target: id, name, fields, refs: [source] }),
    replace: (name: string, { uses, view }: Options) => contribution({ action: "replace", target: id, name, uses: usesOf(uses), refs: [source], view }),
  }
  return described(source)
}
