import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { makeStateMemory } from "../application/records/cells.ts"
import { moveObjectStates } from "../application/use-cases/move-object-states.ts"
import { objectOfState } from "../application/use-cases/object-of-state.ts"
import { readState } from "../application/use-cases/read-state.ts"
import { removeAllStates } from "../application/use-cases/remove-all-states.ts"
import { watchState } from "../application/use-cases/watch-state.ts"
import { writeState } from "../application/use-cases/write-state.ts"
import type { PluginStates } from "../contracts/plugin-states.ts"
import { failures } from "./failures.ts"
import type { InstallationsPorts } from "./installations.contracts.ts"
import { pluginStatesDeclaration } from "./plugin-states.declaration.ts"

export const pluginStatesModule = implement<InstallationsPorts>()(pluginStatesDeclaration, ({ storage }) =>
  Effect.map(makeStateMemory, (memory) => {
    const states = { records: { storage, failures }, memory }
    const pluginStates: PluginStates = Object.freeze({
      read: (ref) => readState(states, ref),
      write: (ref, change) => writeState(states, ref, change),
      watch: (ref, listener) => watchState(states, ref, listener),
      removeAll: (key) => removeAllStates(states, key),
      objectOf: (ref) => objectOfState(states, ref),
      moveObject: (area, from, to) => moveObjectStates(states, area, { from, to }),
    } satisfies PluginStates)
    return { instance: pluginStates, capabilities: { "extension-foundation/host/plugin-states": pluginStates } }
  }),
)
