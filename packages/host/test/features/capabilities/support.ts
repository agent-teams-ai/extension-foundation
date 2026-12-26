import { createHash } from "node:crypto"
import { describeCapability, http, notify } from "@extension-foundation/core"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import type { CapabilityInfo, CapabilityOrigin } from "../../../src/features/access/contracts/capabilities.ts"
import {
  ApplicationCapabilitiesContract,
  CapabilitiesContract,
  NetworkContract,
} from "../../../src/features/capabilities/composition/capabilities.contracts.ts"
import type { CapabilitiesPorts } from "../../../src/features/capabilities/composition/capabilities.contracts.ts"
import { capabilitiesGroup } from "../../../src/features/capabilities/composition/capabilities.group.ts"
import type { ApplicationCapabilities } from "../../../src/features/capabilities/index.ts"

export const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex")
export const notifyInfo: CapabilityInfo = describeCapability(notify, sha256)
export const httpInfo: CapabilityInfo = describeCapability(http.request, sha256)

export const info = (id: string, extra: Partial<CapabilityInfo> = {}): CapabilityInfo =>
  ({ id, effect: "read", input: {}, output: {}, contract: "c", ...extra })

export const owner = (name: string, list: readonly CapabilityInfo[]): ApplicationCapabilities => ({
  list: () => list,
  run: (id) => Promise.resolve([name, id]),
})

export const origin: CapabilityOrigin = {
  activity: "a", area: "area", subject: { kind: "person", id: "ann" }, signal: new AbortController().signal, limits: [],
}

const declaredBy = { authority: "extension-foundation", path: ["host"] }
const applicationDeclaration = declareModule({
  moduleId: "extension-foundation/host/application-capabilities",
  implementationId: "extension-foundation/host/application-capabilities/memory",
  owner: declaredBy, provides: [ApplicationCapabilitiesContract.provide()], slots: [],
})
const networkDeclaration = declareModule({
  moduleId: "extension-foundation/host/network", implementationId: "extension-foundation/host/network/memory",
  owner: declaredBy, provides: [NetworkContract.provide()], slots: [],
})
const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root", implementationId: "extension-foundation/host/test-root/default",
  owner: declaredBy, provides: [], slots: [CapabilitiesContract.slot("capabilities", required())],
})

export class Roots extends Context.Service<Roots, { readonly feature: { readonly capabilities: ApplicationCapabilities } }>()(
  "test/capabilities/Roots",
) {}

export const prepareFeature = <E>(application: Effect.Effect<ApplicationCapabilities, E>) => {
  const applicationModule = implement<CapabilitiesPorts>()(applicationDeclaration, () => Effect.map(application, (value) =>
    ({ instance: value, capabilities: { "extension-foundation/host/application-capabilities": value } })))
  const network = owner("network", [httpInfo])
  const networkModule = implement<CapabilitiesPorts>()(networkDeclaration, () =>
    Effect.succeed({ instance: network, capabilities: { "extension-foundation/host/network": network } }))
  const root = implement<CapabilitiesPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }))
  return effectFor<CapabilitiesPorts>().prepare({
    profileId: "extension-foundation/host/capabilities/test",
    modules: [applicationModule, group("extension-foundation/host/test", [networkModule, capabilitiesGroup, root])],
    roots: { feature: root },
  })
}
