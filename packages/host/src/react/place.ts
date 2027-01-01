import { createElement, Fragment, useContext, useMemo, type ReactNode } from "react"
import { canonicalJson, type Json } from "@extension-foundation/core"
import { useValue, type PlacePoint } from "@extension-foundation/core/ui/react"
import { inputOf } from "../client/index.ts"
import type { ShownItem } from "./contracts.ts"
import { ViewFailure } from "./failure.ts"
import { useHost, ViewOwner } from "./context.ts"
import { attachmentKey, builtInFor, ItemView, sourceKey } from "./view.ts"

function pointId(point: PlacePoint<unknown>): string {
  const link = point.link(void 0)
  if (typeof link !== "object" || link === null || !("target" in link) || typeof link.target !== "string") {
    throw new ViewFailure("error")
  }
  return link.target
}
function jsonInput(value: unknown): Json {
  // canonicalJson validates JSON (including undefined, cycles and non-finite values).
  return JSON.parse(canonicalJson(value as Json)) as Json
}
export function Place<I>(props: {
  readonly point: PlacePoint<I>
  readonly input: NoInfer<I>
  readonly children?: (items: readonly ShownItem[]) => ReactNode
}): ReactNode {
  const host = useHost()
  const owner = useContext(ViewOwner)
  const id = pointId(props.point)
  if (owner !== undefined && id.split("/").slice(0, 2).join("/") !== owner) {throw new ViewFailure("error")}
  const source = host.client.place(id)
  const items = useValue(source)
  const text = canonicalJson(jsonInput(props.input))
  const input = useMemo(() => JSON.parse(text) as Json, [text])
  const shown = useMemo<readonly ShownItem[]>(() => (items ?? []).filter((item) => !item.hidden).map((item) => {
    const mapped = inputOf(item, input)
    return {
      id: item.id, plugin: item.plugin, fields: item.fields,
      title: typeof item.fields.title === "string" ? item.fields.title : item.id,
      ...(typeof item.fields.icon === "string" ? { icon: item.fields.icon } : {}),
      element: createElement(ItemView, { key: builtInFor(item, host.builtIn) === undefined ? sourceKey(item) : attachmentKey(item, mapped), item, input: mapped }),
    }
  }), [items, input, host.builtIn])
  return props.children === undefined
    ? createElement(Fragment, null, ...shown.map((item) => item.element)) : props.children(shown)
}
