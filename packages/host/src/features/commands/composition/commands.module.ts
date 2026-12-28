import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import type { CommandsPorts } from "./commands.contracts.ts"
import { commandsDeclaration } from "./commands.declaration.ts"
import { commandsOf } from "./commands-of.ts"
import { wire } from "./wiring.ts"

export const commandsModule = implement<CommandsPorts>()(commandsDeclaration, (dependencies) =>
  Effect.gen(function* () {
    const owner = commandsOf(wire(dependencies), yield* Effect.scope)
    // Join our actual task first; provider finalizers then drain their own tasks.
    yield* Effect.addFinalizer(() => owner.finalize)
    return { instance: owner.commands, capabilities: { "extension-foundation/host/commands": owner.commands } }
  }),
)
