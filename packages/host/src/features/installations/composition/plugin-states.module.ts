import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { makeStateMemory } from "../application/records/cells.ts"
import { readState } from "../application/use-cases/read-state.ts"
import { removeAllStates } from "../application/use-cases/remove-all-states.ts"
import { watchState } from "../application/use-cases/watch-state.ts"
import { writeState } from "../application/use-cases/write-state.ts"
import type { ObjectId } from "../contracts/object.ts"
import type { PluginStates } from "../contracts/plugin-states.ts"
import { failures } from "./failures.ts"
import type { InstallationsPorts } from "./installations.contracts.ts"
import { pluginStatesDeclaration } from "./plugin-states.declaration.ts"

const unbound: { readonly object?: ObjectId } = {}

export const pluginStatesModule = implement<InstallationsPorts>()(pluginStatesDeclaration, ({ storage }) =>
  Effect.map(makeStateMemory, (memory) => {
    const states = { records: { storage, failures }, memory }
    const pluginStates: PluginStates = Object.freeze({
      read: (ref) => readState(states, ref),
      write: (ref, change) => writeState(states, ref, change),
      watch: (ref, listener) => watchState(states, ref, listener),
      removeAll: (key) => removeAllStates(states, key),
      // No state is bound to an object until the object states of step 6 are written.
      objectOf: () => Effect.succeed(unbound.object),
      moveObject: () => Effect.void,
    } satisfies PluginStates)
    return { instance: pluginStates, capabilities: { "extension-foundation/host/plugin-states": pluginStates } }
  }),
)
