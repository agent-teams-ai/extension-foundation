import { implement } from "@get-modular/effect"
import { Clock, Effect, Scope, Semaphore } from "effect"
import { makeLanes, newActivity } from "../adapters/delivery-queue.ts"
import { deliveryScope } from "../adapters/delivery-scope.ts"
import { matcher } from "../application/operation/values.ts"
import { makeDeliveries } from "../application/use-cases/emit-event.ts"
import { WORKERS } from "../application/records/events.ts"
import type { Delivery } from "../application/records/events.ts"
import { prepareActions } from "../application/use-cases/prepare-actions.ts"
import type { Sets } from "../application/use-cases/refresh-actions.ts"
import { captureOperation, prepareOperationWait } from "../application/operation/captured-operation.ts"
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
    const { running, access, capabilities, diagnostics, events, storage, history, "root-lifetime": rootLifetime } = dependencies
    const clock = yield* Clock.Clock
    const { scope, stop } = yield* deliveryScope
    const sets: Sets = new Map()
    const preparing = new Map<string, object>()
    const publishing = new Map<string, Semaphore.Semaphore>()
    const applicationEvents = new Map(events.map(({ id, data }) => [id, matcher(data)]))
    const lanes = (run: (delivery: Delivery) => Effect.Effect<void>) =>
      Scope.provide(makeLanes({ workers: WORKERS, run }), scope)
    const neighbours = { running, access, diagnostics, failures, sets }
    const stored = { storage, history, scope, stop, rootLifetime, now: () => clock.currentTimeMillisUnsafe() }
    const deliveries = makeDeliveries({ ...neighbours, ...stored, applicationEvents, newActivity, lanes })
    yield* Effect.addFinalizer(() => deliveries.finalize)
    const operations = { ...neighbours, deliveries }
    const actions: Actions = Object.freeze({
      prepareWait: request => prepareOperationWait(operations, request),
      prepare: (area, active, choices, idle) => prepareActions({ sets, capabilities, access, preparing, publishing,
        applicationEvents: events.map(({ id }) => id) }, area,
      { manifests: active.map((p) => p.manifest),
        installations: active.map(({ installation }) => ({ plugin: installation.key.plugin, installationId: installation.installationId })),
        choices, idle }),
      resume: deliveries.replanned,
      capture: (request, options) => captureOperation(operations, request, options),
      run: (request) => runOperation(operations, request),
      items: (area, place) => structuredClone(sets.get(area)?.plan.places.get(place) ?? []),
      describe: (area, operation) => {
        const found = sets.get(area)?.operations.get(operation)
        return found?.admission.current === true ? structuredClone({
          input: found.declared.input,
          output: found.declared.allow.includes("collect") ? { type: "array", items: { anyOf: [
            { type: "object", properties: { source: { type: "string" }, status: { const: "finding" }, value: found.declared.output }, required: ["source", "status", "value"], additionalProperties: false },
            { type: "object", properties: { source: { type: "string" }, status: { enum: ["empty", "denied", "failed", "invalid", "timeout", "unavailable"] } }, required: ["source", "status"], additionalProperties: false },
          ] } } : found.declared.output,
          long: found.declared.long === true,
          effect: found.effect,
        }) : undefined
      },
      emit: deliveries.emit,
      close: deliveries.close,
    } satisfies Actions)
    return { instance: actions, capabilities: { "extension-foundation/host/actions": actions } }
  }),
)
