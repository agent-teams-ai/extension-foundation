import { Effect } from "effect"
import { withheldOf } from "../../domain/missing.ts"
import type { Resolved, Source, ViewArea, ViewSources } from "../ports/views.ts"
/** Reads authoritative identity, then checks the actual running registration and its contract needs after that await. */
export const resolveSource = (ports: ViewSources, state: ViewArea, source: Source) => Effect.gen(function* () {
  const unavailable = () => ports.fail("unavailable", "later")
  if (source.area !== state.area) {return yield* Effect.fail(unavailable())}
  const installation = yield* ports.installations.get({ area: state.area, plugin: source.plugin })
  const active = state.active.find((entry) => entry.installation.key.plugin === source.plugin)
  const runtime = ports.running.observe({ area: state.area, plugin: source.plugin })
  if (installation === undefined || !installation.enabled || active === undefined || runtime === undefined || !runtime.current()
    || installation.installationId !== source.installationId || installation.generationId !== source.generationId
    || active.installation.installationId !== source.installationId || active.installation.generationId !== source.generationId
    || runtime.executionId !== source.executionId || ports.revocation(installation.key) !== source.revocation) {return yield* Effect.fail(unavailable())}
  const contribution = active.manifest.contributes.find((entry) => entry.id === source.contribution)
  if (contribution === undefined || !((contribution.views?.length ?? 0) > 0 || typeof contribution.fields.run === "string")) {return yield* Effect.fail(unavailable())}
  if (withheldOf(active.manifest, contribution, ports.contracts()).length > 0) {return yield* Effect.fail(unavailable())}
  return { source, installation, contribution, runtime: { ...runtime, current: () => runtime.current() && ports.revocation(installation.key) === source.revocation } } satisfies Resolved
})
