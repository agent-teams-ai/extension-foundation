import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { PackagesContract, InstallationsContract, NewerVersionsContract } from "./newer-versions.contracts.ts"
export const newerVersionsDeclaration = declareModule({
  moduleId: "extension-foundation/host/newer-versions",
  implementationId: "extension-foundation/host/newer-versions/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [NewerVersionsContract.provide()],
  slots: [PackagesContract.slot("packages", required()), InstallationsContract.slot("installations", required())],
})
