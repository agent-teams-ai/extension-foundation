import assert from "node:assert/strict"
import test from "node:test"
import { declareModule, defineContract } from "@get-modular/assembly"
import { compileComposition, required } from "@get-modular/core"
import { ActionsContract } from "../../src/features/actions/composition/actions.contracts.ts"
import { actionsDeclaration } from "../../src/features/actions/composition/actions.declaration.ts"
import { GrantsContract } from "../../src/features/grants/composition/grants.contracts.ts"
import { grantsDeclaration } from "../../src/features/grants/composition/grants.declaration.ts"
import { RootLifetimeContract } from "../../src/features/root-lifetime/composition/root-lifetime.contracts.ts"
import { rootLifetimeDeclaration } from "../../src/features/root-lifetime/composition/root-lifetime.declaration.ts"
import { InstanceFactoryContract, PluginPortsContract } from "../../src/features/plugin-instance/composition/plugin-instance.contracts.ts"
import { portsInputDeclaration } from "../../src/features/plugin-instance/composition/plugin-instance.declaration.ts"
import { instanceFactoryDeclaration } from "../../src/composition/instance-factory.declaration.ts"
import { AccessContract, CapabilitiesContract } from "../../src/features/access/composition/access.contracts.ts"
import { accessDeclaration } from "../../src/features/access/composition/access.declaration.ts"
import { capabilitiesDeclaration } from "../../src/features/capabilities/composition/capabilities.declaration.ts"
import { ApplicationCapabilitiesContract } from "../../src/features/capabilities/composition/capabilities.contracts.ts"
import { capabilitiesInputDeclaration } from "../../src/composition/host-inputs.declaration.ts"
import { NetworkContract } from "../../src/features/network/composition/network.contracts.ts"
import { networkDeclaration } from "../../src/features/network/composition/network.declaration.ts"
import { RunningContract } from "../../src/features/running/composition/running.contracts.ts"
import { runningDeclaration } from "../../src/features/running/composition/running.declaration.ts"

const owner = { authority: "extension-foundation", path: ["host", "test"] }
const cases = [
  { contract: ActionsContract, declaration: actionsDeclaration, previous: 2 },
  { contract: GrantsContract, declaration: grantsDeclaration, previous: 3 },
  { contract: RootLifetimeContract, declaration: rootLifetimeDeclaration, previous: 3 },
  { contract: InstanceFactoryContract, declaration: instanceFactoryDeclaration, previous: 2 },
  { contract: PluginPortsContract, declaration: portsInputDeclaration, previous: 2 },
  { contract: AccessContract, declaration: accessDeclaration, previous: 5 },
  { contract: CapabilitiesContract, declaration: capabilitiesDeclaration, previous: 1 },
  { contract: ApplicationCapabilitiesContract, declaration: capabilitiesInputDeclaration, previous: 1 },
  { contract: NetworkContract, declaration: networkDeclaration, previous: 1 },
  { contract: RunningContract, declaration: runningDeclaration, previous: 3 },
] as const

test("root lifetime value changes accept current bindings and reject the previous shapes", async () => {
  for (const entry of cases) {
    const provider = declareModule({
      moduleId: "extension-foundation/test/provider", implementationId: "extension-foundation/test/provider/default",
      owner, provides: entry.declaration.provides, slots: [],
    })
    const legacy = defineContract<unknown>()({ id: entry.contract.id, revision: entry.previous })
    for (const current of [true, false]) {
      const consumer = declareModule({
        moduleId: "extension-foundation/test/consumer", implementationId: "extension-foundation/test/consumer/default",
        owner, provides: [], slots: [current ? entry.contract.slot("value", required()) : legacy.slot("value", required())],
      })
      const declarations = [provider, consumer]
      const result = await compileComposition({ declarations, profile: {
        kind: "get-modular.composition-profile", schemaVersion: 1, profileId: "extension-foundation/test/lifetime-revisions",
        roots: [consumer.moduleId], selections: declarations.map(({ moduleId, implementationId }) => ({ moduleId, implementationId })),
        bindings: [{ consumerImplementationId: consumer.implementationId, slotId: "value", providerImplementationIds: [provider.implementationId] }],
      } })
      if (current) { if (!result.ok) assert.fail(JSON.stringify(result.diagnostics)) }
      else {
        if (result.ok) assert.fail(`${entry.contract.id}: the previous shape unexpectedly bound`)
        assert.ok(result.diagnostics.some(({ code }) => code === "binding.compatibility-mismatch"), JSON.stringify(result.diagnostics))
      }
    }
  }
})
