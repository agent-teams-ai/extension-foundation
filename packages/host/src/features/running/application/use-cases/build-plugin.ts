import type { Manifest, ManifestContribution } from "@extension-foundation/core"
import { Deferred, Effect } from "effect"
import type { Build, Installation, Plugins, PluginRecord, RootLease } from "../ports/instance.ts"
import { backgroundRun } from "./background-run.ts"

interface Start<Ports> {
  readonly value: Installation
  readonly manifest: Manifest
  readonly ports: Ports
  /** Completed right after `running` is written. */
  readonly started: Deferred.Deferred<void>
  readonly record: () => PluginRecord
}

function intervalsOf<Ports>(plugins: Plugins<Ports>, manifest: Manifest) {
  return Effect.forEach(
    manifest.contributes.filter((entry) => entry.target === "host/schedule"),
    (entry: ManifestContribution) => {
      const { every: written } = entry.fields
      const every = plugins.interval(written)
      return every === undefined
        ? Effect.fail(plugins.failures.start("failed", new TypeError(`"${entry.id}" has a bad "every"`)))
        : Effect.succeed({ id: entry.id, every })
    },
  )
}

export function buildPlugin<Ports>(plugins: Plugins<Ports>, start: Start<Ports>): Build {
  const { value, manifest, ports, started } = start
  return Effect.gen(function* () {
    const scheduled = yield* intervalsOf(plugins, manifest)
    yield* plugins.retain(value)
    const instance = yield* plugins.factory.create(value, manifest, plugins.bindPorts(value, ports))
    for (const { id, every } of scheduled) {
      const call = (cause: Parameters<typeof instance.invoke>[2], lifetime: RootLease) =>
        Effect.suspend(() => {
          const record = start.record()
          return record.state === "running" && record.runtime?.matches(value) === true
            ? record.runtime.call(id, {}, cause, { signal: record.controller.signal, lifetime,
              admitted: () => record.state === "running" && record.runtime?.matches(value) === true })
            : Effect.fail(plugins.failures.call("unavailable", "never"))
        })
      const alive = () => start.record().state === "running" && start.record().runtime?.matches(value) === true
      const run = backgroundRun(plugins, { value, contribution: id, call })
      const loop = plugins.schedule({ every, alive, run })
      yield* Effect.forkScoped(Deferred.await(started).pipe(Effect.andThen(loop)))
    }
    return instance
  })
}
