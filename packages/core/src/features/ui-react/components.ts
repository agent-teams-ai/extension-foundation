import { createContext, createElement, useContext, type ElementType, type FC, type ReactNode } from "react"
// Types only: the descriptions carry TypeBox schemas, which would otherwise be bundled into every view.
import type { ComponentDescription, FieldProps, Kind, Props } from "../ui/index.ts"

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

function drawnAs<P>(kind: string): FC<P> {
  return function Standard(props: P) {
    return createElement(useDrawn(kind), props as object)
  }
}

export function component<P>(description: ComponentDescription<P>): FC<P> {
  return drawnAs<P>(description.kind)
}

const standard = <P>(kind: Kind): FC<P> => drawnAs<P>(kind)

export type Container<P> = P & { children?: ReactNode }

export const Stack = standard<Container<Props["stack"]>>("stack")
export const Row = standard<Container<Props["row"]>>("row")
export const Text = standard<Container<Props["text"]>>("text")
export const Action = standard<Props["action"]>("action")
export const Field = standard<FieldProps>("field")
export const List = standard<Container<Props["list"]>>("list")
export const Section = standard<Container<Props["section"]>>("section")
export const Card = standard<Container<Props["card"]>>("card")
export const Form = standard<Container<Props["form"]>>("form")
export const Tabs = standard<Container<Props["tabs"]>>("tabs")
export const Table = standard<Props["table"]>("table")
export const Image = standard<Props["image"]>("image")
export const Status = standard<Props["status"]>("status")

/** What a view needs of a place. Every place of the contract has this shape. */
export interface PlacePoint<I> { readonly input?: I; link(input: I): unknown; readonly add: unknown }

/** Shows the contributions of a place inside a view. */
export function Place<I>(props: { point: PlacePoint<I>; input: NoInfer<I> }): ReactNode {
  return createElement(useDrawn("place"), props)
}
