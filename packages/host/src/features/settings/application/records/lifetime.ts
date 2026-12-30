import { Effect } from "effect"
import type { PluginKey } from "../ports/neighbours.ts"
import type { Sources } from "./records.ts"
/** Borrow the existing owner; resolve the lifetime only after custody was acquired. */
export const inInstallation = <A, E>(sources: Sources, key: PluginKey, use: (scoped: PluginKey) => Effect.Effect<A, E>) =>
  sources.custody.share(key, Effect.gen(function* () {
    const found = yield* sources.installations.get(key)
    if (found === undefined) {return yield* Effect.fail(sources.failures.value(key.plugin, ["not installed"]))}
    if (found.pending?.binding.action === "remove") {return yield* Effect.fail(sources.failures.value(key.plugin, ["installation retiring"]))}
    if (found.installationId === undefined) {return yield* Effect.fail(sources.failures.storage(new Error("settings installation unavailable")))}
    if (key.installationId !== undefined && key.installationId !== found.installationId) {
      return yield* Effect.fail(sources.failures.value(key.plugin, ["installation changed"]))
    }
    return yield* use({ ...key, installationId: found.installationId, ...(found.revision === undefined ? {} : { installationRevision: found.revision }) })
  }))
