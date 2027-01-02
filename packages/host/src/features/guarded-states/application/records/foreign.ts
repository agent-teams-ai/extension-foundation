import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import { Effect, Option } from "effect"
import type { Caller, Cause, ResolvedState, StateRef } from "../ports/neighbours.ts"
import { allowed, pinned } from "./rights-check.ts"
import type { Guard } from "./rights-check.ts"
export interface Foreign {
  readonly area: string; readonly caller: Caller; readonly state: string; readonly itemKey: Json | undefined; readonly cause: Cause
  readonly bound?: ResolvedState
  readonly revocation?: number
}
const refOf = ({ area, state, itemKey, cause, bound }: Foreign): StateRef => bound?.ref ?? {
  key: { area, plugin: state.split("/").slice(0, 2).join("/") }, state, subject: cause.subject,
  ...(itemKey === undefined ? {} : { itemKey }),
}
const objectKey = (object: ResolvedState["object"]) => object === undefined ? "absent" : canonicalJson({ type: object.type, id: object.id })
export const resolveForeign = (guard: Guard, foreign: Foreign) => Effect.gen(function* () {
  const resolved = yield* guard.states.resolve(yield* pinned(guard, refOf(foreign)))
  const before = foreign.bound
  if (before !== undefined) {
    if (before.ref.installation.installationId !== resolved.ref.installation.installationId ||
      before.ref.installation.generationId !== resolved.ref.installation.generationId ||
      before.ref.installation.data !== resolved.ref.installation.data) {return yield* guard.failures.call("unavailable", "later")}
    if (objectKey(before.object) !== objectKey(resolved.object)) {return yield* guard.failures.call("denied", "never")}
  }
  return resolved
})
/** A failed or unanswered access decision never allows a value. */
export const authorizeForeign = (guard: Guard, foreign: Foreign, resolved: ResolvedState) => Effect.gen(function* () {
  const decision = yield* guard.access.decide({ area: foreign.area, target: foreign.state, input: resolved.ref.itemKey ?? null, caller: foreign.caller, cause: foreign.cause }).pipe(
    Effect.timeoutOption("5 seconds"), Effect.catchDefect(() => Effect.succeed(Option.none())),
  )
  const answer = Option.getOrUndefined(decision)
  if (answer?.allowed !== true) {return yield* guard.failures.call("denied", answer?.retry ?? "never")}
  if (resolved.object !== undefined && !(yield* allowed(guard, resolved.ref, { effect: "read", object: resolved.object }))) {return yield* guard.failures.call("denied", "never")}
})
