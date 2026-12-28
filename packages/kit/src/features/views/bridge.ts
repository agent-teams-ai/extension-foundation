// Bundled into every `web.js`: React components that draw through the port of the Host.
import { createElement, Fragment, useLayoutEffect, useRef, useState, type FC, type ReactNode } from "react"
import { createPortal } from "react-dom"
import type { DelayedTextFieldProps, TypedEdit, ViewHost } from "@extension-foundation/core/ui"
import { createTypedEdit } from "@extension-foundation/core/ui/react"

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
  const edit = useRef<TypedEdit | undefined>(undefined)
  useLayoutEffect(() => {
    place.current?.append(component.element)
    return () => { edit.current?.close(); edit.current = undefined; component.close() }
  }, [component])
  useLayoutEffect(() => {
    if (kind === "field" && isDelayed(props)) {
      let authority = edit.current
      if (authority === undefined) {
        authority = edit.current = createTypedEdit(props.value)
        props.onReady({ reset: authority.reset })
      }
      const { mode: _mode, intent, onReady: _onReady, onChange, ...rest } = props
      component.show({ ...rest, value: authority.render(props.value, intent).value,
        onChange: (value: string) => onChange(value, authority.change(value)) })
    } else {
      edit.current?.close()
      edit.current = undefined
      component.show(props)
    }
  })
  const content = component.content instanceof Document ? component.content.body : component.content
  return createElement(Fragment, null,
    createElement("span", { ref: place, style: { display: "contents" } }), createPortal(children, content))
}

function isDelayed(props: object): props is DelayedTextFieldProps {
  return "mode" in props && props.mode === "delayed"
}
