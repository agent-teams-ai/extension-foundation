import { implement } from "@get-modular/effect"
import { Effect, Scope } from "effect"
import { makeLanes, newActivity } from "../adapters/delivery-queue.ts"
import { matcher } from "../application/operation/values.ts"
import { makeDeliveries } from "../application/use-cases/emit-event.ts"
import { WORKERS } from "../application/records/events.ts"
import type { Delivery } from "../application/records/events.ts"
import { refreshActions } from "../application/use-cases/refresh-actions.ts"
import type { Sets } from "../application/use-cases/refresh-actions.ts"
import { runOperation } from "../application/use-cases/run-operation.ts"
import type { Actions } from "../contracts/actions.ts"
import { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { ActionsPorts } from "./actions.contracts.ts"
import { actionsDeclaration } from "./actions.declaration.ts"

const failures = Object.freeze({
  call: (code: string, retry: CallFailed["retry"], detail?: CallFailed["detail"]) =>
    new CallFailed({ code, retry, ...(detail === undefined ? {} : { detail }) }),
})

export const actionsModule = implement<ActionsPorts>()(actionsDeclaration, (dependencies) =>
  Effect.gen(function* () {
    const { running, access, capabilities, diagnostics, events, storage, history } = dependencies
    const scope = yield* Effect.scope
    const sets: Sets = new Map()
    const applicationEvents = new Map(events.map(({ id, data }) => [id, matcher(data)]))
    const lanes = (run: (delivery: Delivery) => Effect.Effect<void>) =>
      Scope.provide(makeLanes({ workers: WORKERS, run }), scope)
    const neighbours = { running, access, diagnostics, failures, sets }
    const stored = { storage, history, scope }
    const deliveries = makeDeliveries({ ...neighbours, ...stored, applicationEvents, newActivity, lanes })
    const operations = { ...neighbours, deliveries }
    const actions: Actions = Object.freeze({
      refresh: (area, active, choices, idle) =>
        Effect.suspend(() => {
          const known = { sets, capabilities, applicationEvents: events.map(({ id }) => id) }
          const installed = { manifests: active.map((p) => p.manifest), choices, idle }
          const { conflicts, facts } = refreshActions(known, area, installed)
          // Stored deliveries go on only with the new plan and its rights.
          return access.refresh(area, facts).pipe(Effect.andThen(deliveries.replanned(area)), Effect.as(conflicts))
        }),
      run: (request) => runOperation(operations, request),
      items: (area, place) => structuredClone(sets.get(area)?.plan.places.get(place) ?? []),
      describe: (area, operation) => {
        const found = sets.get(area)?.operations.get(operation)
        return found && structuredClone({
          input: found.declared.input,
          output: found.declared.output,
          long: found.declared.long === true,
          effect: found.effect,
        })
      },
      emit: deliveries.emit,
    } satisfies Actions)
    return { instance: actions, capabilities: { "extension-foundation/host/actions": actions } }
  }),
)
