import type { Effect } from "effect"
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

export function areaCommands(wired: Wired, state: AreaState, gate: Gate): AreaCommands {
  const { area } = state
  // One change at a time, `settle` included; `close` waits for it.
  const changing = <A, E>(work: Effect.Effect<A, E>) => state.queue.withPermit(reading(gate, work))
  return Object.freeze({
    ...pluginCommands(wired, state, { gate, changing }),
    ...permissionCommands(wired, state, { gate, changing }),
    list: () => reading(gate, listPlugins(wired.installations, state)),
    items: (place) => wired.neighbours.actions.items(area, place),
    call: (operation, input, by, open) =>
      reading(gate, callOperation(wired, area, { target: operation, input, by, ...(open === undefined ? {} : { open }) })),
    emit: (event, data, { eventId, by }) =>
      reading(gate, emitEvent(wired, area, { name: event, id: eventId, data, by })),
    relations: () => reading(gate, wired.neighbours.relations.build(state.active, state.choices)),
    diagnostics: () => reading(gate, wired.neighbours.diagnostics.list(area)),
  } satisfies AreaCommands)
}
