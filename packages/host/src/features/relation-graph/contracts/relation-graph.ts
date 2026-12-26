import type { Effect } from "effect"
import type { Relations } from "./relations.ts"
import type { ActivePlugin } from "../../actions/contracts/actions.ts"
import type { Choices } from "../../installations/contracts/installations.ts"

export type { Answer, GraphLink, GraphNode, LinkKind, NodeKind, Relations } from "./relations.ts"
export interface RelationGraph {
  readonly build: (active: readonly ActivePlugin[], choices: Choices) => Effect.Effect<Relations>
}
