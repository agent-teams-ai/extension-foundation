import { lazy, type ComponentType, type LazyExoticComponent } from "react"
import type { ViewContext } from "@extension-foundation/core/run"
import type { BuiltIn } from "./contracts.ts"
import type { ViewItem } from "../client/contracts.ts"
import { ViewFailure } from "./failure.ts"

export interface ViewProps { readonly ctx: ViewContext }
type Loaded = LazyExoticComponent<ComponentType<ViewProps>>
// Immutable application builds, never the attachment token. Each retry gets a fresh lazy record.
const builds = new WeakMap<BuiltIn["plugin"], Map<string, Loaded>>()
// The author View contract is callable; exotic React object wrappers are not
// admitted by this adapter. A callable default may render those wrappers.
function isComponent(value: unknown): value is ComponentType<ViewProps> { return typeof value === "function" }
async function load(build: BuiltIn, contribution: string): Promise<{ default: ComponentType<ViewProps> }> {
  const entry = build.plugin.contributes.find((candidate) => `${build.plugin.id}/${candidate.name}` === contribution)
  for (const view of entry?.views ?? []) {
    const file = await view.load()
    if (typeof file === "object" && file !== null && "default" in file && isComponent(file.default)) {
      return { default: file.default }
    }
  }
  throw new ViewFailure("no-view")
}
export function builtInView(build: BuiltIn, item: ViewItem, attempt: number): Loaded {
  let entries = builds.get(build.plugin)
  if (entries === undefined) { entries = new Map(); builds.set(build.plugin, entries) }
  if (attempt !== 0) {return lazy(() => load(build, item.contribution))}
  const key = JSON.stringify([build.version, build.digest, item.contribution])
  let component = entries.get(key)
  if (component === undefined) {
    component = lazy(() => load(build, item.contribution))
    entries.set(key, component)
  }
  return component
}
