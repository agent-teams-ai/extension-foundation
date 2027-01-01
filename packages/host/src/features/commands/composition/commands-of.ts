import { maintainArea } from "./maintain-area.ts"
import { maintenanceIn } from "./maintenance.ts"
import { closeCommandsIn } from "./close-commands.ts"
import { submissionsIn } from "./submissions.ts"
import { Deferred, Effect, Exit } from "effect"
import type { Scope } from "effect"
import { createAreaState } from "../application/records/area-state.ts"
import type { AreaState } from "../application/records/area-state.ts"
import { closeAreas } from "../application/use-cases/close-areas.ts"
import { settle } from "../application/use-cases/settle.ts"
import type { AreaCommands, CommandFailure, Commands } from "../contracts/commands.ts"
import { HostError } from "../contracts/host-error.ts"
import { isAreaId } from "../domain/area-id.ts"
import { areaCommands } from "./area-commands.ts"
import type { ViewCommands } from "../contracts/view.ts"
import type { Gate } from "./area-commands.ts"
import { asPublished } from "./failures.ts"
import type { Wired } from "./wiring.ts"

interface Entry {
  readonly state: AreaState
  opened: Deferred.Deferred<AreaCommands & ViewCommands, CommandFailure>
  failed: boolean
  ready: boolean
}

const closeAreaWork = (wired: Wired, areas: ReadonlyMap<string, Entry>,
  maintenance: ReturnType<typeof maintenanceIn>, submissions: ReturnType<typeof submissionsIn>) => Effect.gen(function* () {
    yield* maintenance.close
    const deliveries = yield* wired.neighbours.actions.close
    const plugins = yield* closeAreas(wired.neighbours.running, [...areas.values()].map((entry) => entry.state))
    const pending = submissions.pending()
    const cleanup = [...areas.values()].flatMap((entry) => entry.state.cleanupDebts)
    return { complete: deliveries.complete && plugins.complete && pending === 0 && cleanup.length === 0, settled: deliveries.settled && plugins.settled && pending === 0,
      debts: [...deliveries.debts, ...plugins.debts, ...cleanup.slice(0, 64), ...(cleanup.length > 64 ? [{ kind: "additional-cleanup-pending", count: cleanup.length - 64 }] : []), ...(pending === 0 ? [] : [{ code: "installation-publication-pending", count: pending }])] }
  })

/** The areas of one Host. The first `area` of an id settles it, the others share the answer. */
export function commandsOf(wired: Wired, scope: Scope.Scope) {
  const areas = new Map<string, Entry>()
  const submissions = submissionsIn(scope)
  let closed = false
  const gate: Gate = {
    current: () => !closed,
    open: Effect.suspend(() => (closed ? Effect.fail(new HostError("host-closed")) : Effect.void)),
  }
  const maintenance = maintenanceIn(scope, submissions, { current: () => !closed,
    daily: () => Effect.forEach([...areas.values()].filter((entry) => entry.ready),
      (entry) => maintainArea(wired, entry.state, gate)).pipe(Effect.asVoid),
  })
  const opening = (id: string, entry: Entry) => {
    const opened = entry.opened
    return Effect.andThen(gate.open, maintenance.opened(maintainArea(wired, entry.state, gate))).pipe(
      Effect.andThen(entry.state.queue.withPermit(Effect.andThen(gate.open, asPublished(settle(wired, entry.state))))),
      Effect.tap(() => wired.neighbours.actions.resume(id)),
      Effect.tap(() => Effect.sync(() => { entry.ready = true })),
      Effect.as(areaCommands(wired, entry.state, gate, submissions)),
      Effect.exit,
      Effect.flatMap((exit) => Effect.sync(() => {
        Deferred.doneUnsafe(opened, exit)
        entry.failed = Exit.isFailure(exit)
      })),
    )
  }
  const area = (id: string) =>
    Effect.andThen(
      gate.open,
      Effect.suspend((): Effect.Effect<AreaCommands & ViewCommands, CommandFailure> => {
        if (!isAreaId(id)) {
          return Effect.fail(new HostError("bad-area"))
        }
        const known = areas.get(id)
        if (known !== undefined) {
          if (known.failed) {
            known.failed = false
            known.ready = false
            known.opened = Deferred.makeUnsafe()
            return Effect.andThen(Effect.forkIn(opening(id, known), scope), Deferred.await(known.opened))
          }
          return Deferred.await(known.opened)
        }
        const entry: Entry = { state: createAreaState(id, wired.newActivity), opened: Deferred.makeUnsafe(), failed: false, ready: false }
        areas.set(id, entry)
        return Effect.andThen(Effect.forkIn(opening(id, entry), scope), Deferred.await(entry.opened))
      }),
    )
  const close = closeCommandsIn(() => closeAreaWork(wired, areas, maintenance, submissions))
  const stopAdmission = Effect.sync(() => {
    closed = true
    for (const entry of areas.values()) { entry.state.reviews.clear(); entry.state.recovery.clear() }
  })
  const commands = Object.freeze({
    area,
    close: Effect.andThen(stopAdmission, close.close),
    closed: () => closed,
  } satisfies Commands)
  return { commands, finalize: Effect.andThen(stopAdmission, close.finalize) }
}
