import type { ComponentType, ReactNode } from "react"
import type { Plugin } from "@extension-foundation/core"
import type { Kind, Props, ThemeSource } from "@extension-foundation/core/ui"
import type { ClientTimer } from "../client/options.ts"
import type { NativeFieldProps } from "./native-field.ts"
import type { PageSetup } from "../dom/index.ts"
import type { PluginClient, ViewItem } from "../client/contracts.ts"

/** Built-in view modules export a callable default component. Object wrappers such
 * as React.memo need a callable default wrapper that renders the memo component.
 */
export interface BuiltIn { readonly plugin: Plugin; readonly version: string; readonly digest: string }
export interface FailureProps {
  readonly pluginTitle: string
  readonly plugin: string
  readonly reason: "error" | "timeout" | "no-view" | "component"
  readonly repeat: () => void
}
export type Components = { readonly [K in Kind]?: ComponentType<Props[K] & { children?: ReactNode }> }
export interface ShownItem {
  readonly id: string
  readonly plugin: string
  readonly title: string
  readonly icon?: string
  readonly fields: ViewItem["fields"]
  readonly element: ReactNode
}
export interface PluginHostProps {
  readonly client: PluginClient
  readonly theme: ThemeSource
  readonly components: Components
  /** Resolve an arbitrary named kind only after the standard table misses.
   * Private 0.2 migration: replace the special table with an application-owned
   * lookup function. Return a stable component; inherited/getter semantics stay
   * with that function. Native component descriptors are unchanged.
   */
  readonly special?: (name: string) => ComponentType<never> | undefined
  readonly builtIn?: readonly BuiltIn[]
  /** Page-owned setup; installed views remain unavailable until explicitly supplied. */
  readonly page?: Omit<PageSetup, "theme" | "createField">
  /** Trusted uncontrolled native text presentation; W2 owns value, events and selection. */
  readonly nativeField?: ComponentType<NativeFieldProps>
  readonly failure: ComponentType<FailureProps>
  readonly timer?: ClientTimer
  readonly children?: ReactNode
}
