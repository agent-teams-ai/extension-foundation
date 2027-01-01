import type { Manifest } from "@extension-foundation/core"
import { Deferred, Effect } from "effect"
import type { Installation, Plugins, PluginRecord } from "../ports/instance.ts"
import { buildPlugin } from "./build-plugin.ts"

/** Every candidate builds schedules in its own native instance scope. */
export function candidateBuild<Ports>(plugins: Plugins<Ports>, record: PluginRecord,
  next: { readonly value: Installation; readonly manifest: Manifest; readonly ports: Ports }) {
  const started = Deferred.makeUnsafe<void>()
  return { build: buildPlugin(plugins, { ...next, started, record: () => record }), activate: () => Deferred.doneUnsafe(started, Effect.void) }
}
