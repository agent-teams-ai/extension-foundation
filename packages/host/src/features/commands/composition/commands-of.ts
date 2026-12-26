import { Deferred, Effect } from "effect"
import type { Scope } from "effect"
import { createAreaState } from "../application/records/area-state.ts"
import type { AreaState } from "../application/records/area-state.ts"
import { closeAreas } from "../application/use-cases/close-areas.ts"
import { settle } from "../application/use-cases/settle.ts"
import type { AreaCommands, CommandFailure, Commands } from "../contracts/commands.ts"
import { HostError } from "../contracts/host-error.ts"
import { isAreaId } from "../domain/area-id.ts"
import { areaCommands } from "./area-commands.ts"
import type { Gate } from "./area-commands.ts"
import { asPublished } from "./failures.ts"
import type { Wired } from "./wiring.ts"

interface Entry {
  readonly state: AreaState
  readonly opened: Deferred.Deferred<AreaCommands, CommandFailure>
}

/** The areas of one Host. The first `area` of an id settles it, the others share the answer. */
export function commandsOf(wired: Wired, scope: Scope.Scope): Commands {
  const areas = new Map<string, Entry>()
  let closed = false
  const gate: Gate = {
    open: Effect.suspend(() => (closed ? Effect.fail(new HostError("host-closed")) : Effect.void)),
  }
  const opening = (id: string, entry: Entry) =>
    entry.state.queue.withPermit(Effect.andThen(gate.open, asPublished(settle(wired, entry.state)))).pipe(
      Effect.as(areaCommands(wired, entry.state, gate)),
      Effect.onError(() =>
        Effect.sync(() => {
          areas.delete(id)
        }),
      ),
      Effect.exit,
      Effect.flatMap((exit) => Deferred.done(entry.opened, exit)),
    )
  const area = (id: string) =>
    Effect.andThen(
      gate.open,
      Effect.suspend((): Effect.Effect<AreaCommands, CommandFailure> => {
        if (!isAreaId(id)) {
          return Effect.fail(new HostError("bad-area"))
        }
        const known = areas.get(id)
        if (known !== undefined) {
          return Deferred.await(known.opened)
        }
        const entry: Entry = { state: createAreaState(id), opened: Deferred.makeUnsafe() }
        areas.set(id, entry)
        return Effect.andThen(Effect.forkIn(opening(id, entry), scope), Deferred.await(entry.opened))
      }),
    )
  return Object.freeze({
    area,
    close: Effect.suspend(() => {
      closed = true
      return closeAreas(wired.neighbours.running, [...areas.values()].map((entry) => entry.state))
    }),
    closed: () => closed,
  } satisfies Commands)
}
