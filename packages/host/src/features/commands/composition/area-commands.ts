import type { Submissions } from "./submissions.ts"
import { callFrom } from "./call-from.ts"
import { nestedItems, openView, viewItems } from "./view-items.ts"
import { assetFile } from "./asset-file.ts"
import { watchState } from "./watch-state.ts"
import type { ViewCommands } from "../contracts/view.ts"
import { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import { Effect } from "effect"
import { readOperation } from "../application/use-cases/read-operation.ts"
import { publishOperation } from "./publish-operation.ts"
import { callOperation } from "../application/use-cases/call-operation.ts"
import { emitEvent } from "../application/use-cases/emit-event.ts"
import { listPlugins } from "../application/use-cases/list-plugins.ts"
import type { AreaState } from "../application/records/area-state.ts"
import type { AreaCommands } from "../contracts/commands.ts"
import { reading } from "./gate.ts"
import type { Gate } from "./gate.ts"
import { permissionCommands } from "./permission-commands.ts"
import { pluginCommands } from "./plugin-commands.ts"
import type { Wired } from "./wiring.ts"

export type { Gate } from "./gate.ts"

export function areaCommands(wired: Wired, state: AreaState, gate: Gate, submissions: Submissions): AreaCommands & ViewCommands {
  const { area } = state
  // One change at a time, `settle` included; `close` waits for it.
  const changing = <A, E>(work: Effect.Effect<A, E>) => state.queue.withPermit(reading(gate, work)).pipe(Effect.ensuring(state.changes.emit(area)), Effect.tap(() => wired.neighbours.actions.resume(area)))
  return Object.freeze({
    closeReviews: (connection) => { state.reviews.disconnect(connection) },
    changes: (listener) => state.changes.watch(area, listener),
    viewItems: (place, by) => reading(gate, viewItems(wired, state, place, by)),
    openView: (request, by) => state.queue.withPermit(reading(gate, openView(wired, state, request, by))),
    nestedItems: (parent, place, input, by) => state.queue.withPermit(reading(gate, nestedItems(wired, state, parent, place, input, by))),
    assetFile: (from, view, part) => reading(gate, assetFile(wired, state, { source: from, view, part }))
      .pipe(Effect.mapError((failure) => failure instanceof CallFailed ? failure : new CallFailed({ code: "failed", retry: "later" }))),
    callFrom: (...[from, target, request, by]: Parameters<ViewCommands["callFrom"]>) => {
      try {
        const input = structuredClone(request.input)
        const open = structuredClone(request.open)
        const actor = { ...by }
        return Effect.andThen(gate.open, callFrom(wired, state, { from, target, input, by: actor, open, ...(request.instance === undefined ? {} : { instance: request.instance }) }))
          .pipe(Effect.mapError((failure) => failure instanceof CallFailed ? failure : new CallFailed({ code: "failed", retry: "later" })))
      } catch { return Effect.fail(new CallFailed({ code: "bad-value", retry: "never" })) }
    },
    watchState: (from, wanted, by, observer) => Effect.andThen(gate.open, watchState(wired, state, { from, wanted, by, observer })).pipe(Effect.mapError((failure) => failure instanceof CallFailed ? failure : new CallFailed({ code: "failed", retry: "later" }))),
    ...pluginCommands(wired, state, { gate, changing }, submissions),
    ...permissionCommands(wired, state, { gate, changing }),
    list: () => reading(gate, listPlugins(wired.installations, state)),
    newerVersions: () => reading(gate, Effect.gen(function* () {
      const { items } = yield* wired.installations.list(area)
      return yield* wired.versionPreparation.newer(items)
    })),
    items: (place) => wired.neighbours.actions.items(area, place),
    call: (operation, input, { by, open, expected }) =>
      reading(gate, callOperation(wired, area, { target: operation, input, by, ...(open === undefined ? {} : { open }), ...(expected === undefined ? {} : { expected }) })),
    emit: (event, data, { eventId, by }) =>
      reading(gate, emitEvent(wired, area, { name: event, id: eventId, data, by })),
    relations: () => reading(gate, wired.neighbours.relations.build(state.active, state.choices)),
    operation: (plugin, operation, by) => reading(gate, readOperation(
      { permissions: wired.permissions, failures: wired.failures, operations: { outcome: wired.installations.outcome, execution: wired.operationExecution } }, area, { plugin, operation, by }).pipe(Effect.map(publishOperation))),
    diagnostics: () => reading(gate, wired.neighbours.diagnostics.list(area)),
  } satisfies AreaCommands & ViewCommands)
}
