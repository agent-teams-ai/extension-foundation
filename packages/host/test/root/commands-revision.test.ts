import assert from "node:assert/strict"
import test from "node:test"
import { declareModule, defineContract } from "@get-modular/assembly"
import { compileComposition, required } from "@get-modular/core"
import { CommandsContract } from "../../src/features/commands/composition/commands.contracts.ts"
import { commandsDeclaration } from "../../src/features/commands/composition/commands.declaration.ts"

// This fixture exercises compilation only. The Host retains its native Effect execution model;
// no factory or resource is acquired before an incompatible composition is refused.
const owner = { authority: "extension-foundation", path: ["host", "test"] }
const provider = declareModule({
  moduleId: "extension-foundation/test/commands-provider",
  implementationId: "extension-foundation/test/commands-provider/default",
  owner, provides: commandsDeclaration.provides, slots: [],
})
const legacy = defineContract<unknown>()({ id: "extension-foundation/host/commands", revision: 9 })

const compile = (current: boolean) => {
  const consumer = declareModule({
    moduleId: "extension-foundation/test/commands-consumer",
    implementationId: "extension-foundation/test/commands-consumer/default",
    owner, provides: [],
    slots: [current ? CommandsContract.slot("commands", required()) : legacy.slot("commands", required())],
  })
  const declarations = [provider, consumer]
  return compileComposition({
    declarations,
    profile: {
      kind: "get-modular.composition-profile", schemaVersion: 1,
      profileId: "extension-foundation/test/commands-revision",
      roots: [consumer.moduleId],
      selections: declarations.map(({ moduleId, implementationId }) => ({ moduleId, implementationId })),
      bindings: [{
        consumerImplementationId: consumer.implementationId,
        slotId: "commands", providerImplementationIds: [provider.implementationId],
      }],
    },
  })
}

test("Commands with activity pages accepts its current consumer and refuses revision 9", async () => {
  const current = await compile(true)
  if (!current.ok) assert.fail(JSON.stringify(current.diagnostics))
  const stale = await compile(false)
  assert.equal(stale.ok, false)
  assert.ok(stale.diagnostics.some(({ code }) => code === "binding.compatibility-mismatch"), JSON.stringify(stale.diagnostics))
})
