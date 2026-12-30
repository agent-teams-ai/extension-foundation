import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { ApplicationCollectionsContract, CapabilitiesContract, NamesContract } from "./names.contracts.ts"

export const namesDeclaration = declareModule({
  moduleId: "extension-foundation/host/names",
  implementationId: "extension-foundation/host/names/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [NamesContract.provide()],
  slots: [CapabilitiesContract.slot("capabilities", required()), ApplicationCollectionsContract.slot("collections", required())],
})
