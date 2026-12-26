import { Effect } from "effect"
import { callOperation } from "../application/use-cases/call-operation.ts"
import { choose } from "../application/use-cases/choose.ts"
import { emitEvent } from "../application/use-cases/emit-event.ts"
import { removePlugin } from "../application/use-cases/remove-plugin.ts"
import { setEnabled } from "../application/use-cases/set-enabled.ts"
import { ordering, picking } from "../domain/choices.ts"
import { install } from "../application/use-cases/install.ts"
import { listPlugins } from "../application/use-cases/list-plugins.ts"
import { previewPackage } from "../application/use-cases/preview-package.ts"
import type { AreaState } from "../application/records/area-state.ts"
import type { AreaCommands, CommandFailure } from "../contracts/commands.ts"
import { asPublished } from "./failures.ts"
import type { Wired } from "./wiring.ts"

/** Refuses once the Host is closed. */
export interface Gate {
  readonly open: Effect.Effect<void, CommandFailure>
}

/** A read, refused after `close`. */
const reading = <A, E>(gate: Gate, work: Effect.Effect<A, E>) => Effect.andThen(gate.open, asPublished(work))

export function areaCommands(wired: Wired, state: AreaState, gate: Gate): AreaCommands {
  const { area } = state
  // One change at a time, `settle` included; `close` waits for it.
  const changing = <A, E>(work: Effect.Effect<A, E>) => state.queue.withPermit(reading(gate, work))
  const enabled = (plugin: string, revision: number, on: boolean) =>
    changing(setEnabled(wired, state, { plugin, revision, enabled: on }))
  return Object.freeze({
    preview: (source) => reading(gate, previewPackage(wired.sources, area, source)),
    install: (preview, by) => changing(install(wired, state, { preview, by })),
    enable: (plugin, revision) => enabled(plugin, revision, true),
    disable: (plugin, revision) => enabled(plugin, revision, false),
    remove: (plugin, revision, data) => changing(removePlugin(wired, state, { plugin, revision, data })),
    choose: (target, contribution) => changing(choose(wired, state, picking(target, contribution))),
    order: (target, contributions) => changing(choose(wired, state, ordering(target, contributions))),
    list: () => reading(gate, listPlugins(wired.installations, state)),
    items: (place) => wired.neighbours.actions.items(area, place),
    call: (operation, input, by) => reading(gate, callOperation(wired, area, { target: operation, input, by })),
    emit: (event, data, { eventId, by }) =>
      reading(gate, emitEvent(wired, area, { name: event, id: eventId, data, by })),
    relations: () => reading(gate, wired.neighbours.relations.build(state.active, state.choices)),
    diagnostics: () => reading(gate, wired.neighbours.diagnostics.list(area)),
  } satisfies AreaCommands)
}
