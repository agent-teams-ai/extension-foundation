import { pendingStateCleanup } from "../application/use-cases/pending-state-cleanup.ts"
import { cleanupRejectedState } from "../application/use-cases/cleanup-rejected-state.ts"
import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { invalidateStateWatches } from "../application/use-cases/invalidate-state-watches.ts"
import { stageStateSet } from "../application/use-cases/stage-state-set.ts"
import { keepStateSets } from "../application/use-cases/keep-state-sets.ts"
import { readSet } from "../application/records/set-records.ts"
import type { StateSets } from "../contracts/state-sets.ts"
import { makeStateMemory } from "../application/records/cells.ts"
import { moveObjectStates } from "../application/use-cases/move-object-states.ts"
import { objectOfState } from "../application/use-cases/object-of-state.ts"
import { resolveState } from "../application/use-cases/resolve-state.ts"
import { readState } from "../application/use-cases/read-state.ts"
import { removeAllStates } from "../application/use-cases/remove-all-states.ts"
import { watchState } from "../application/use-cases/watch-state.ts"
import { writeState } from "../application/use-cases/write-state.ts"
import type { PluginStates } from "../contracts/plugin-states.ts"
import { failures } from "./failures.ts"
import type { InstallationsPorts } from "./installations.contracts.ts"
import { pluginStatesDeclaration } from "./plugin-states.declaration.ts"

export const pluginStatesModule = implement<InstallationsPorts>()(pluginStatesDeclaration, ({ storage, custody }) =>
  Effect.map(makeStateMemory, (memory) => {
    const states = { custody, records: { storage, failures }, memory }
    const pluginStates: PluginStates = Object.freeze({
      invalidate: target => invalidateStateWatches(memory, target),
      resolve: (ref) => resolveState(states, ref),
      read: (ref) => readState(states, ref),
      write: (ref, change) => writeState(states, ref, change),
      watch: (ref, listener) => watchState(states, ref, listener),
      removeAll: (key, approval) => removeAllStates(states, key, approval),
      objectOf: (ref) => objectOfState(states, ref),
      moveObject: (area, from, to) => moveObjectStates(states, area, { from, to }),
    } satisfies PluginStates)
    const sets: StateSets = {
      pendingCleanup: area => pendingStateCleanup(states.records, area),
      cleanupRejected: (key, target, before) => cleanupRejectedState(states, key, target, before),
      retain: custody.retain,
      read: (key, set, state) => readSet(states.records, { key, set, ...(state === undefined ? {} : { state }) }),
      stage: (request, use) => stageStateSet(states, request, use),
      keepOnly: (key, keep) => keepStateSets(states, key, keep),
    }
    return { instance: pluginStates, capabilities: { "extension-foundation/host/plugin-states": pluginStates, "extension-foundation/host/state-sets": sets } }
  }),
)
