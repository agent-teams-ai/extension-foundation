import type { Manifest, ManifestContribution } from "@extension-foundation/core"
import { Deferred, Effect } from "effect"
import type { Build, Installation, Plugins, PluginRecord, StartFailure } from "../ports/instance.ts"
import { recordId, stopRecord } from "../records/plugin-records.ts"
import { backgroundRun } from "./background-run.ts"

interface Start<Ports> {
  readonly value: Installation
  readonly manifest: Manifest
  readonly ports: Ports
  /** Completed right after `running` is written. */
  readonly started: Deferred.Deferred<void>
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

function buildOf<Ports>(plugins: Plugins<Ports>, start: Start<Ports>): Build {
  const { value, manifest, ports, started } = start
  return Effect.gen(function* () {
    const scheduled = yield* intervalsOf(plugins, manifest)
    const instance = yield* plugins.factory.create(value, manifest, ports)
    for (const { id, every } of scheduled) {
      const call = (cause: Parameters<typeof instance.invoke>[2]) =>
        Effect.suspend(() => {
          const record = plugins.records.get(recordId(value.key))
          return record?.state === "running" && record.runtime !== undefined
            ? record.runtime.call(id, {}, cause, record.controller.signal)
            : Effect.fail(plugins.failures.call("unavailable", "never"))
        })
      const alive = () => plugins.records.get(recordId(value.key))?.state === "running"
      const run = backgroundRun(plugins, { value, contribution: id, call })
      const loop = plugins.schedule({ every, alive, run })
      yield* Effect.forkScoped(Deferred.await(started).pipe(Effect.andThen(loop)))
    }
    return instance
  })
}

async function failure<Ports>(plugins: Plugins<Ports>, record: PluginRecord, error: unknown): Promise<StartFailure> {
  const report = await record.owner.close()
  if (record.state === "starting") {
    record.state = "failed"
  }
  const known = plugins.failures.isStart(error) ? error : undefined
  if (report.debts.length > 0) {
    return plugins.failures.start(known?.reason ?? "failed", { error: known?.cause ?? error, debts: report.debts })
  }
  return known ?? plugins.failures.start("failed", error)
}

/** Never rejects: the answer is the failure of the start, or nothing. */
async function launch<Ports>(
  plugins: Plugins<Ports>,
  record: PluginRecord,
  start: Start<Ports> & { readonly build: Build },
): Promise<StartFailure | undefined> {
  const { value, build, started } = start
  const id = recordId(value.key)
  try {
    const instance = await record.owner.prepare()
    // A `stop` may have come between the end of the build and here; no `await` from this check to `running`.
    if (plugins.records.get(id) !== record || record.state !== "starting") {
      await record.owner.close()
      return plugins.failures.start("stopped")
    }
    record.runtime = plugins.openRuntime({
      domainId: id,
      digest: value.digest,
      instance,
      owner: record.owner,
      build,
      abandoned: record.abandoned,
    })
    record.state = "running"
    Deferred.doneUnsafe(started, Effect.void)
    return undefined
  } catch (error) {
    return await failure(plugins, record, error)
  }
}

function refusal<Ports>(plugins: Plugins<Ports>, id: string): StartFailure | undefined {
  if (plugins.phase !== "open") {
    return plugins.failures.start(plugins.phase === "closing" ? "stopping" : "stopped")
  }
  const state = plugins.records.get(id)?.state
  if (state === "starting" || state === "running") {
    return plugins.failures.start("already-running")
  }
  return state === "stopping" ? plugins.failures.start("stopping") : undefined
}

export function startPlugin<Ports>(
  plugins: Plugins<Ports>,
  value: Installation,
  manifest: Manifest,
  ports: Ports,
): Effect.Effect<void, StartFailure> {
  // Uninterruptible from writing `starting` until the interrupt handler is in place.
  return Effect.uninterruptibleMask((restore) =>
    Effect.suspend(() => {
      const id = recordId(value.key)
      const refused = refusal(plugins, id)
      if (refused !== undefined) {
        return Effect.fail(refused)
      }
      const start = { value, manifest, ports, started: Deferred.makeUnsafe<void>() }
      const build = buildOf(plugins, start)
      const record: PluginRecord = {
        state: "starting",
        owner: plugins.openOwner(build),
        controller: new AbortController(),
        abandoned: new Set(),
      }
      // `starting` is written before the first `await`, so two starts cannot both pass.
      plugins.records.set(id, record)
      return restore(Effect.promise(() => launch(plugins, record, { ...start, build }))).pipe(
        Effect.onInterrupt(() => Effect.promise(() => stopRecord(plugins, id, record))),
        Effect.flatMap((failed) => (failed === undefined ? Effect.void : Effect.fail(failed))),
      )
    }),
  )
}
