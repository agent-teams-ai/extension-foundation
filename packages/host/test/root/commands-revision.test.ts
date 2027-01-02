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
const legacy10 = defineContract<unknown>()({ id: "extension-foundation/host/commands", revision: 10 })
const legacy11 = defineContract<unknown>()({ id: "extension-foundation/host/commands", revision: 11 })

const legacy12 = defineContract<unknown>()({ id: "extension-foundation/host/commands", revision: 12 })

const legacy13 = defineContract<unknown>()({ id: "extension-foundation/host/commands", revision: 13 })

const compile = (revision: 10 | 11 | 12 | 13 | 14) => {
  const consumer = declareModule({
    moduleId: "extension-foundation/test/commands-consumer",
    implementationId: "extension-foundation/test/commands-consumer/default",
    owner, provides: [],
    slots: [revision === 14 ? CommandsContract.slot("commands", required()) : (revision === 13 ? legacy13 : revision === 12 ? legacy12 : revision === 11 ? legacy11 : legacy10).slot("commands", required())],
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

test("Commands with guarded view results accepts revision 14 and refuses revisions 10 through 13", async () => {
  const current = await compile(14)
  if (!current.ok) assert.fail(JSON.stringify(current.diagnostics))
  for (const revision of [10, 11, 12, 13] as const) {
    const stale = await compile(revision)
    assert.equal(stale.ok, false)
    assert.ok(stale.diagnostics.some(({ code }) => code === "binding.compatibility-mismatch"), JSON.stringify(stale.diagnostics))
  }
})
