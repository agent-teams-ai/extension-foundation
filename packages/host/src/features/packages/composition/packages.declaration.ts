import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { PackagesContract, PackageSourcesContract } from "./packages.contracts.ts"

export const packagesDeclaration = declareModule({
  moduleId: "extension-foundation/host/packages",
  implementationId: "extension-foundation/host/packages/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [PackagesContract.provide()],
  slots: [PackageSourcesContract.slot("sources", required())],
})
