import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import type { CommandsPorts } from "./commands.contracts.ts"
import { commandsDeclaration } from "./commands.declaration.ts"
import { commandsOf } from "./commands-of.ts"
import { wire } from "./wiring.ts"

export const commandsModule = implement<CommandsPorts>()(commandsDeclaration, (dependencies) =>
  Effect.gen(function* () {
    const commands = commandsOf(wire(dependencies), yield* Effect.scope)
    // Released first: every slot it uses is still there.
    yield* Effect.addFinalizer(() => commands.close)
    return { instance: commands, capabilities: { "extension-foundation/host/commands": commands } }
  }),
)
