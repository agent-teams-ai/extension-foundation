import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { effectGraph } from "../adapters/effect-graph.ts"
import { buildRelations } from "../application/use-cases/build-relations.ts"
import type { RelationGraph } from "../contracts/relation-graph.ts"
import type { RelationGraphPorts } from "./relation-graph.contracts.ts"
import { relationGraphDeclaration } from "./relation-graph.declaration.ts"

export const relationGraphModule = implement<RelationGraphPorts>()(relationGraphDeclaration, () =>
  Effect.sync(() => {
    const relationGraph: RelationGraph = Object.freeze({
      build: (active, choices) => buildRelations(effectGraph, active, choices),
    } satisfies RelationGraph)
    return {
      instance: relationGraph,
      capabilities: { "extension-foundation/host/relation-graph": relationGraph },
    }
  }),
)
