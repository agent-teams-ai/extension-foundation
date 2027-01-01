import assert from "node:assert/strict"
import test from "node:test"
import { declareModule, defineContract } from "@get-modular/assembly"
import { compileComposition, required } from "@get-modular/core"
import { actionsDeclaration } from "../../src/features/actions/composition/actions.declaration.ts"
import { callsDeclaration } from "../../src/features/calls/composition/calls.declaration.ts"
import { commandsDeclaration } from "../../src/features/commands/composition/commands.declaration.ts"
import { runningDeclaration } from "../../src/features/running/composition/running.declaration.ts"
import { namesDeclaration } from "../../src/features/names/composition/names.declaration.ts"
import { collectionsInputDeclaration } from "../../src/composition/host-inputs.declaration.ts"
import { prepareHost } from "../../src/composition/host.root.ts"

const cases = [
  { name: "actions", current: 8, previous: 7, declaration: actionsDeclaration },
  { name: "calls", current: 5, previous: 4, declaration: callsDeclaration },
  { name: "running", current: 6, previous: 5, declaration: runningDeclaration },
  { name: "commands", current: 11, previous: 10, declaration: commandsDeclaration },
  { name: "names", current: 3, previous: 2, declaration: namesDeclaration },
  { name: "application-collections", current: 1, previous: 2, declaration: collectionsInputDeclaration },
] as const
const owner = { authority: "extension-foundation", path: ["host", "test"] }

test("typed call contracts bind their revisions and refuse incompatible revisions", async () => {
  for (const { name, current, previous, declaration } of cases) {
    const id = `extension-foundation/host/${name}`
    const currentContract = defineContract<unknown>()({ id, revision: current })
    const previousContract = defineContract<unknown>()({ id, revision: previous })
    const provider = declareModule({ moduleId: `test/${name}-provider`, implementationId: `test/${name}-provider/default`,
      owner, provides: declaration.provides, slots: [] })
    for (const [contract, expected] of [[currentContract, true], [previousContract, false]] as const) {
      const consumer = declareModule({ moduleId: `test/${name}-consumer`, implementationId: `test/${name}-consumer/default`,
        owner, provides: [], slots: [contract.slot(name, required())] })
      const declarations = [provider, consumer]
      const result = await compileComposition({ declarations, profile: { kind: "get-modular.composition-profile", schemaVersion: 1,
        profileId: `test/${name}-revision`, roots: [consumer.moduleId],
        selections: declarations.map(({ moduleId, implementationId }) => ({ moduleId, implementationId })),
        bindings: [{ consumerImplementationId: consumer.implementationId, slotId: name, providerImplementationIds: [provider.implementationId] }],
      } })
      assert.equal(result.ok, expected, JSON.stringify(result))
      if (!result.ok) assert.ok(result.diagnostics.some(({ code }) => code === "binding.compatibility-mismatch"))
    }
  }
})

test("the actual Host plan binds typed call edges at the intended exact revisions", async () => {
  const result = await prepareHost()
  if (result.status !== "prepared") assert.fail(JSON.stringify(result))
  const bindings = result.composition.plan.bindings
  for (const [consumer, slot, revision] of [["calls", "actions", 8], ["commands", "actions", 8], ["commands", "calls", 5], ["actions", "running", 6], ["commands", "names", 3], ["names", "collections", 1], ["actions", "collections", 1]] as const) {
    const entry = bindings.find((binding) => binding.consumerImplementationId === `extension-foundation/host/${consumer}/default` && binding.slotId === slot)
    assert.ok(entry, `${consumer}/${slot}`)
    const contract = slot === "collections" ? "application-collections" : slot
    assert.deepEqual(entry.compatibility, { family: "exact", familyVersion: 1, token: `extension-foundation/host/${contract}/r${revision}` })
  }
})

test("application collection input cannot be omitted from either native consumer", async () => {
  for (const declaration of [actionsDeclaration, namesDeclaration]) {
    const slot = declaration.slots.find((item) => item.slotId === "collections")
    assert.ok(slot)
    const consumer = declareModule({ moduleId: `test/${declaration.moduleId.split("/").at(-1)}-consumer`,
      implementationId: `test/${declaration.moduleId.split("/").at(-1)}-consumer/default`, owner, provides: [], slots: [slot] })
    const result = await compileComposition({ declarations: [consumer], profile: { kind: "get-modular.composition-profile", schemaVersion: 1,
      profileId: "test/collections-missing", roots: [consumer.moduleId],
      selections: [{ moduleId: consumer.moduleId, implementationId: consumer.implementationId }], bindings: [] } })
    assert.equal(result.ok, false)
  }
})
