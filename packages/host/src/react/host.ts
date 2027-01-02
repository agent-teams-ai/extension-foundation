import { createElement, type ReactNode } from "react"
import type { PluginClient } from "../client/contracts.ts"
import type { PluginHostProps } from "./contracts.ts"
import { Host, NestedPlace, useHost } from "./context.ts"
import { Place } from "./place.ts"
import { WindowsLayer } from "./windows.ts"

/** The application owns the client. Unmounting this provider never closes it. */
export function PluginHost(props: PluginHostProps): ReactNode {
  return createElement(Host.Provider, { value: props },
    createElement(NestedPlace.Provider, { value: Place },
      createElement(WindowsLayer, null, props.children)))
}
export function usePluginClient(): PluginClient { return useHost().client }
