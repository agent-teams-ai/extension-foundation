import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { PlaceChoicesContract, PluginStorageContract } from "./place-choices.contracts.ts"
export const placeChoicesDeclaration = declareModule({
  moduleId: "extension-foundation/host/place-choices",
  implementationId: "extension-foundation/host/place-choices/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [PlaceChoicesContract.provide()],
  slots: [PluginStorageContract.slot("storage", required())],
})
