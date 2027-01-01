import { Effect } from "effect"
import type { Installation } from "../ports/records.ts"
import type { AdoptionGuard, VersionApplicationInput, VersionApplicationPorts, VersionIdentity } from "../ports/version-application.ts"
import type { AreaState } from "../records/area-state.ts"
import { runningSelection, sameRunningSelection } from "../records/area-state.ts"
import { settle } from "./settle.ts"

/** Acknowledges native publication by changing the existing area entry, never by restarting it. */
export function adoptVersion<Ports, Relations, Entry>(ports: VersionApplicationPorts<Ports, Relations, Entry>, state: AreaState,
  input: VersionApplicationInput, adoption: { readonly selected: Installation; readonly guard: AdoptionGuard }): Effect.Effect<VersionIdentity, unknown> {
  const { selected, guard } = adoption
  const available = () => input.isCurrent() && !guard.signal.aborted && guard.current()
  const check = Effect.suspend(() => available() ? Effect.void : Effect.fail(ports.failures.revision(selected.key.plugin)))
  const host = input.hostOpen.pipe(Effect.mapError(() => ports.failures.revision(selected.key.plugin)))
  const verify = Effect.gen(function* () {
    yield* check
    yield* host
    yield* check
    const fresh = yield* ports.selection.observe(selected.key)
    yield* check
    yield* host
    yield* check
    const actual = fresh.installation
    if (actual === undefined || !actual.enabled || actual.pending?.binding.action === "remove" ||
      !sameRunningSelection(actual, selected)) {return yield* Effect.fail(ports.failures.revision(selected.key.plugin))}
  })
  return state.queue.withPermit(Effect.gen(function* () {
    yield* verify
    const existing = state.running.get(selected.key.plugin)
    if (existing === undefined || (!sameRunningSelection(existing, input.current) && !sameRunningSelection(existing, selected))) {
      return yield* Effect.fail(ports.failures.revision(selected.key.plugin))
    }
    // Native B already exists. stopExtra must see B before it compares the canonical listing.
    state.running.set(selected.key.plugin, runningSelection(selected))
    yield* settle({ ...ports, adoptionGuard: check.pipe(Effect.andThen(host), Effect.andThen(check)) }, state)
    yield* verify
    const adopted = state.running.get(selected.key.plugin)
    if (adopted === undefined || !sameRunningSelection(adopted, selected)) {return yield* Effect.fail(ports.failures.revision(selected.key.plugin))}
    return Object.freeze({ installationId: selected.installationId, generationId: selected.generationId, headRevision: selected.headRevision })
  }))
}
