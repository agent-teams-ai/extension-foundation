import { Effect, Semaphore } from "effect"
import type { Access, Capabilities } from "../ports/access.ts"
import { refreshActions } from "./refresh-actions.ts"
import type { Sets } from "./refresh-actions.ts"

const superseded = () => Effect.die(new Error("action-plan-superseded"))

/** Revokes changed admissions before any asynchronous publication work can fail. */
export function prepareActions(
  state: { readonly sets: Sets; readonly capabilities: Capabilities; readonly access: Access;
    readonly applicationEvents: readonly string[]; readonly applicationCollections: readonly import("../../contracts/application-collections.ts").ApplicationCollection[]; readonly preparing: Map<string, object>;
    readonly publishing: Map<string, Semaphore.Semaphore> },
  area: string,
  installed: Parameters<typeof refreshActions>[2],
) {
  const { conflicts, facts, set } = refreshActions(state, area, installed)
  const previous = state.sets.get(area)
  for (const [id, operation] of previous?.operations ?? []) {
    const next = set.operations.get(id)
    if (next !== operation) {operation.admission.current = false}
    if (operation.collectOwner !== undefined && next?.collectOwner !== operation.collectOwner) {operation.collectOwner.current = false}
    for (const [entry, admission] of operation.collectAdmissions ?? []) {
      if (next?.collectAdmissions?.get(entry) !== admission) {admission.current = false}
    }
  }
  for (const listener of previous?.listeners.keys() ?? []) {
    if (!set.listeners.has(listener)) {previous?.listeners.delete(listener)}
  }
  state.preparing.set(area, set)
  let published = false
  const lock = state.publishing.get(area) ?? Semaphore.makeUnsafe(1)
  state.publishing.set(area, lock)
  const current = () => state.preparing.get(area) === set && !published
  const publish = lock.withPermit(Effect.suspend(() => {
    if (!current()) {return superseded()}
    return state.access.refresh(area, facts).pipe(Effect.andThen(Effect.suspend(() => {
      if (!current()) {return superseded()}
      published = true
      state.sets.set(area, set)
      return Effect.succeed(conflicts)
    })))
  }))
  return { publish }
}
