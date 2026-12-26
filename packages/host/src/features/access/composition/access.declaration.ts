import { declareModule } from "@get-modular/assembly"
import { AccessContract } from "./access.contracts.ts"

export const testAccessDeclaration = declareModule({
  moduleId: "extension-foundation/host/access",
  implementationId: "extension-foundation/host/access/test-allow-all",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [AccessContract.provide()],
  slots: [],
})
