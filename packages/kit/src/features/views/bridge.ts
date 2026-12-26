// Bundled into every `web.js`: React components that draw through the port of the Host.
import { createElement, Fragment, useLayoutEffect, useRef, useState, type FC, type ReactNode } from "react"
import { createPortal } from "react-dom"
import type { ViewHost } from "@extension-foundation/core/ui"

type Drawn = FC<{ children?: ReactNode }>

/** One stable component for each kind: a new one would lose typed text. */
export function bridge(host: ViewHost): (kind: string) => Drawn {
  const kinds = new Map<string, Drawn>()
  return (kind) => {
    let component = kinds.get(kind)
    if (component === undefined) kinds.set(kind, component = drawn(host, kind))
    return component
  }
}

const drawn = (host: ViewHost, kind: string): Drawn => function Component({ children, ...props }) {
  const [component] = useState(() => host.create(kind))
  const place = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    place.current?.append(component.element)
    return () => component.close()
  }, [component])
  useLayoutEffect(() => { component.show(props) })
  const content = component.content instanceof Document ? component.content.body : component.content
  return createElement(Fragment, null,
    createElement("span", { ref: place, style: { display: "contents" } }), createPortal(children, content))
}
