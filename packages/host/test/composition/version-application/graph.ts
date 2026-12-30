import { declareModule } from "@get-modular/assembly"
import { effectFor, implement } from "@get-modular/effect"
import { Effect } from "effect"
import { hostModules } from "../../../src/composition/host.modules.ts"
import { hostInputs } from "../../../src/composition/host.inputs.ts"
import type { HostPorts } from "../../../src/composition/host.inputs.ts"
import { connectionsModule } from "../../../src/features/connections/composition/connections.module.ts"
import { commandsDeclaration } from "../../../src/features/commands/composition/commands.declaration.ts"

const declaration = declareModule({ moduleId: "test/private-version-application", implementationId: "test/private-version-application/root",
  owner: { authority: "extension-foundation", path: ["test"] }, provides: [], slots: commandsDeclaration.slots })
const root = implement<HostPorts>()(declaration, deps => Effect.succeed({ instance: deps, capabilities: {} }))

export const prepareVersionHost = () => effectFor<HostPorts>().prepare({ profileId: "test/private-version-application", modules: [...hostModules, root],
    roots: { probe: root, connections: connectionsModule }, inputs: hostInputs })
