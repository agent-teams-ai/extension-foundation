import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { ApplicationCapabilitiesContract, CapabilitiesContract, NetworkContract } from "./capabilities.contracts.ts"

export const capabilitiesDeclaration = declareModule({
  moduleId: "extension-foundation/host/capabilities",
  implementationId: "extension-foundation/host/capabilities/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [CapabilitiesContract.provide()],
  slots: [
    ApplicationCapabilitiesContract.slot("application-capabilities", required()),
    NetworkContract.slot("network", required()),
  ],
})
