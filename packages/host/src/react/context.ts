import { createContext, useContext, type ComponentType } from "react"
import type { PlacePoint } from "@extension-foundation/core/ui/react"
import type { PluginHostProps } from "./contracts.ts"

export const Host = createContext<PluginHostProps | undefined>(undefined)
// The trusted render root supplies the nested-place component once. Views borrow
// it without importing the place that itself renders those views.
export const NestedPlace = createContext<ComponentType<{
  readonly point: PlacePoint<unknown>
  readonly input: unknown
}> | undefined>(undefined)
export const ViewOwner = createContext<string | undefined>(undefined)

export function useHost(): PluginHostProps {
  const host = useContext(Host)
  if (host === undefined) {throw new Error("PluginHost is required")}
  return host
}
export function useNestedPlace() {
  const place = useContext(NestedPlace)
  if (place === undefined) {throw new Error("PluginHost is required")}
  return place
}
