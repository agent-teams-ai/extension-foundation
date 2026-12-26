import { declareModule } from "@get-modular/assembly"
import { DiagnosticsContract } from "./diagnostics.contracts.ts"

export const diagnosticsDeclaration = declareModule({
  moduleId: "extension-foundation/host/diagnostics",
  implementationId: "extension-foundation/host/diagnostics/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [DiagnosticsContract.provide()],
  slots: [],
})
