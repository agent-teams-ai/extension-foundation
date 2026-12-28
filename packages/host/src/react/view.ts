import {
  createElement, Suspense, useCallback, useEffect, useMemo, useState, type ElementType, type ReactNode,
} from "react"
import { canonicalJson, type Json } from "@extension-foundation/core"
import { ComponentsProvider } from "@extension-foundation/core/ui/react"
import type { ViewAttachment, ViewItem } from "../client/contracts.ts"
import { browserTimer } from "../client/options.ts"
import type { BuiltIn } from "./contracts.ts"
import { FailureBoundary, missingComponent, unavailablePlace, ViewFailure } from "./failure.ts"
import { useHost, useNestedPlace, ViewOwner } from "./context.ts"
import { builtInView, type ViewProps } from "./loader.ts"

interface ItemProps { readonly item: ViewItem; readonly input: Json }
function Ready(props: { readonly loaded: ElementType<ViewProps>; readonly attachment: ViewAttachment; readonly ready: () => void }): ReactNode {
  useEffect(props.ready, [props.ready])
  return createElement(props.loaded, { ctx: props.attachment.ctx })
}
function Mounted(props: ItemProps & { readonly build: BuiltIn; readonly attempt: number }): ReactNode {
  const host = useHost()
  const nestedPlace = useNestedPlace()
  const identity = attachmentKey(props.item, props.input)
  const [attachment, setAttachment] = useState<ViewAttachment>()
  const [timedOut, timeout] = useState(false)
  const [stopTimer, saveTimer] = useState<() => void>(() => () => {})
  const resolve = useMemo(() => (kind: string): ElementType => {
    if (kind === "place") {return nestedPlace}
    const [, standard] = Object.entries(host.components).find(([name]) => name === kind) ?? []
    const component = standard ?? host.special?.(kind)
    if (component === undefined) {return missingComponent()}
    // The core bridge supplies the props belonging to the selected named component.
    return component as ElementType
  }, [host.components, host.special, nestedPlace])
  useEffect(() => {
    const owned = host.client.view(props.item, props.input, {
      root: document, styles: document.head, overlay: document.body, place: unavailablePlace, theme: host.theme,
    })
    setAttachment(owned)
    let active = true
    const stop = (host.timer ?? browserTimer).after(10_000, () => { if (active) {timeout(true)} })
    saveTimer(() => stop)
    return () => { active = false; stop(); owned.close() }
  }, [host.client, host.timer, host.theme, identity])
  const ready = useCallback(() => { stopTimer() }, [stopTimer])
  const loaded = useMemo(() => builtInView(props.build, props.item, props.attempt),
    [props.build.plugin, props.build.version, props.build.digest, props.item.contribution, props.attempt])
  if (timedOut) {throw new ViewFailure("timeout")}
  return attachment === undefined ? null : createElement(ViewOwner.Provider, { value: props.item.plugin },
    createElement(ComponentsProvider, { resolve }, createElement(Suspense, { fallback: null },
      createElement(Ready, { loaded, attachment, ready }))))
}
export function ItemView(props: ItemProps): ReactNode {
  const host = useHost()
  const [attempt, retry] = useState(0)
  const build = host.builtIn?.find(({ plugin, version, digest }) =>
    plugin.id === props.item.plugin && version === props.item.version && digest === props.item.digest)
  const fallback = (reason: "error" | "timeout" | "no-view" | "component") => createElement(host.failure, {
    plugin: props.item.plugin, pluginTitle: props.item.pluginTitle, reason, repeat: () => { retry((value) => value + 1) },
  })
  return createElement(FailureBoundary, { key: attempt, fallback }, build === undefined
    ? fallback("no-view") : createElement(Mounted, { ...props, build, attempt }))
}
/** Data identity controls attachment replacement, including a same-version reinstall. */
export function attachmentKey(item: ViewItem, input: Json): string {
  return canonicalJson([item.plugin, item.version, item.digest, item.contribution, item.from.reference, item.uses, item.settings ?? null, input])
}
