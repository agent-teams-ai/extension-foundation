import { mayCall } from "@extension-foundation/core/run"
import { Effect } from "effect"
import type { Json } from "@extension-foundation/core"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { ObjectId } from "../../installations/contracts/object.ts"
import { causeOf } from "../application/records/cause.ts"
import { resolveSource } from "../application/records/view-source.ts"
import type { AreaState } from "../application/records/area-state.ts"
import type { ResolvedSource, ViewInstance } from "../contracts/view.ts"
import type { Wired } from "./wiring.ts"
const settingsDependent = (on: unknown): boolean => typeof on === "object" && on !== null
  && Object.values(on).some((bound: unknown) => typeof bound !== "string")

export const callFrom = (wired: Wired, state: AreaState, request: { readonly from: ResolvedSource; readonly target: string; readonly input: Json; readonly by: Subject; readonly open: readonly ObjectId[]; readonly instance?: ViewInstance }) => Effect.scoped(Effect.gen(function* () {
  const admitted = yield* state.queue.withPermit(Effect.gen(function* () {
    const { from, target, input, by, open, instance } = request
    const guarded = instance?.target === target ? instance : undefined
    if (guarded !== undefined && !guarded.current()) {return yield* Effect.fail(wired.viewSources.fail("unavailable", "later"))}
    const found = yield* resolveSource(wired.viewSources, state, from)
    const needsSettings = found.contribution.uses.some(({ on }) => settingsDependent(on))
    const settings = needsSettings ? yield* wired.permissions.settings.read({ ...found.installation.key, installationId: found.installation.installationId }, by) : undefined
    const checked = yield* resolveSource(wired.viewSources, state, from)
    const { contribution } = checked
    if ((typeof contribution.fields.run === "string" && contribution.fields.run !== target)
      || !mayCall(contribution.uses, { target, input }, guarded?.input, settings)) {return yield* Effect.fail(wired.viewSources.fail("denied", "never"))}
    if (guarded !== undefined && !guarded.current()) {return yield* Effect.fail(wired.viewSources.fail("unavailable", "later"))}
    const cause = { ...(yield* causeOf(wired, by, 10_000)), open }
    const caller = { plugin: from.plugin, version: checked.installation.version, contribution: from.contribution }
    const captured = yield* wired.neighbours.calls.capture({ area: state.area, target: state.rename(target), input, cause, caller,
      installationId: checked.installation.installationId }, { current: () => checked.runtime.current() && (guarded === undefined || guarded.current()), ...(guarded?.observeSettlement === undefined ? {} : { observeSettlement: guarded.observeSettlement }) })
    return { captured, runtime: checked.runtime, guarded }
  }))
  if (admitted.guarded !== undefined && !admitted.guarded.current()) {return yield* Effect.fail(wired.viewSources.fail("unavailable", "later"))}
  const value = yield* admitted.captured.call
  yield* state.queue.withPermit(Effect.gen(function* () {
    if (!admitted.runtime.current() || (admitted.guarded !== undefined && !admitted.guarded.current())) {return yield* Effect.fail(wired.viewSources.fail("unavailable", "later"))}
    yield* resolveSource(wired.viewSources, state, request.from)
    if (!admitted.runtime.current() || (admitted.guarded !== undefined && !admitted.guarded.current())) {return yield* Effect.fail(wired.viewSources.fail("unavailable", "later"))}
  }))
  const source = request.from
  return { value, current: () => {
    const active = state.active.find((entry) => entry.installation.key.plugin === source.plugin)
    return (admitted.guarded === undefined || admitted.guarded.current()) && admitted.runtime.current() && active !== undefined && active.installation.installationId === source.installationId
      && active.installation.generationId === source.generationId
  } }
}))
