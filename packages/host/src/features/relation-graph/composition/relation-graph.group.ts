import { group } from "@get-modular/effect"
import { relationGraphModule } from "./relation-graph.module.ts"

export const relationGraphGroup = group("extension-foundation/host/relation-graph", [relationGraphModule])
