import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { RelationGraph } from "../contracts/relation-graph.ts"

export const RelationGraphContract = defineContract<RelationGraph>()({ id: "extension-foundation/host/relation-graph", revision: 1 })

export interface RelationGraphPorts extends CapabilitiesOf<typeof RelationGraphContract> {}
