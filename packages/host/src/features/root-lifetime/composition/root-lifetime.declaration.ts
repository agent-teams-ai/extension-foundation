import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { GrantsContract, InstallationSessionContract, RootLifetimeContract } from "./root-lifetime.contracts.ts"

export const rootLifetimeDeclaration = declareModule({
  moduleId: "extension-foundation/host/root-lifetime",
  implementationId: "extension-foundation/host/root-lifetime/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [RootLifetimeContract.provide()],
  slots: [GrantsContract.slot("grants", required()), InstallationSessionContract.slot("session", required())],
})
