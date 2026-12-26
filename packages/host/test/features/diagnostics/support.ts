import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import { DiagnosticsContract } from "../../../src/features/diagnostics/composition/diagnostics.contracts.ts"
import type { DiagnosticsPorts } from "../../../src/features/diagnostics/composition/diagnostics.contracts.ts"
import { diagnosticsGroup } from "../../../src/features/diagnostics/composition/diagnostics.group.ts"
import type { Diagnostics } from "../../../src/features/diagnostics/contracts/diagnostics.ts"

export const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root",
  implementationId: "extension-foundation/host/test-root/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [],
  slots: [DiagnosticsContract.slot("diagnostics", required())],
})

export class Roots extends Context.Service<Roots, { readonly app: { readonly diagnostics: Diagnostics } }>()("test/Roots") {}

export const prepareDiagnostics = () => {
  const root = implement<DiagnosticsPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }),
  )
  return effectFor<DiagnosticsPorts>().prepare({
    profileId: "extension-foundation/host/diagnostics/test",
    modules: [diagnosticsGroup, root],
    roots: { app: root },
  })
}
