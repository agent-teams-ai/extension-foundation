import { createContext, createElement, useContext, type ElementType, type FC, type ReactNode } from "react"
import { components, type ComponentDescription } from "../ui/index.ts"
import type { Props } from "../ui/index.ts"

export type Resolve = (kind: string) => ElementType | undefined
const Components = createContext<Resolve | undefined>(undefined)

/** `resolve` returns the same value for the same kind each time; a new one would lose typed text. */
export function ComponentsProvider(props: { resolve: Resolve; children?: ReactNode }): ReactNode {
  return createElement(Components.Provider, { value: props.resolve }, props.children)
}

function useDrawn(kind: string): ElementType {
  const drawn = useContext(Components)?.(kind)
  if (drawn === undefined) throw new Error(`no implementation of the component "${kind}": give one to ComponentsProvider`)
  return drawn
}

export function component<P>(description: ComponentDescription<P>): FC<P> {
  return function Standard(props: P) {
    return createElement(useDrawn(description.kind), props as object)
  }
}

export type Container<P> = P & { children?: ReactNode }

export const Stack = component<Container<Props["stack"]>>(components.stack)
export const Row = component<Container<Props["row"]>>(components.row)
export const Text = component<Container<Props["text"]>>(components.text)
export const Action = component<Props["action"]>(components.action)
export const Field = component<Props["field"]>(components.field)
export const List = component<Container<Props["list"]>>(components.list)
export const Section = component<Container<Props["section"]>>(components.section)
export const Card = component<Container<Props["card"]>>(components.card)
export const Form = component<Container<Props["form"]>>(components.form)
export const Tabs = component<Container<Props["tabs"]>>(components.tabs)
export const Table = component<Props["table"]>(components.table)
export const Image = component<Props["image"]>(components.image)
export const Status = component<Props["status"]>(components.status)

/** What a view needs of a place. Every place of the contract has this shape. */
export interface PlacePoint<I> { readonly input?: I; link(input: I): unknown; readonly add: unknown }

/** Shows the contributions of a place inside a view. */
export function Place<I>(props: { point: PlacePoint<I>; input: NoInfer<I> }): ReactNode {
  return createElement(useDrawn("place"), props)
}
