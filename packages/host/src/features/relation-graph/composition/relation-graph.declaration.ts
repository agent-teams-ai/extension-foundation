import { declareModule } from "@get-modular/assembly"
import { RelationGraphContract } from "./relation-graph.contracts.ts"

export const relationGraphDeclaration = declareModule({
  moduleId: "extension-foundation/host/relation-graph",
  implementationId: "extension-foundation/host/relation-graph/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [RelationGraphContract.provide()],
  slots: [],
})
