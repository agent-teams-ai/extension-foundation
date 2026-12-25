import type { Effect } from "effect"
import type { ActivePlugin } from "../../actions/contracts/actions.ts"
import type { Choices } from "../../installations/contracts/installations.ts"

export type NodeKind = "plugin" | "place" | "item" | "operation" | "event" | "state" | "capability"
/** A manifest does not say what it observes: a target that no active plugin opens is an `operation`. */
export interface GraphNode { readonly id: string; readonly kind: NodeKind; readonly missing?: true }
export type LinkKind =
  | "opens" | "add" | "change" | "check" | "wrap" | "replace" | "observe" | "handle" | "uses" | "requires"
export interface GraphLink {
  readonly from: string
  readonly to: string
  readonly kind: LinkKind
  readonly contribution?: string
  readonly optional?: true
  readonly chosen?: true
}
/** At most 1,000 items; `complete: false` says that there were more. */
export interface Answer<T> { readonly complete: boolean; readonly items: readonly T[] }
/** `explain` and `path` take a node id (`plugin:acme/notes`); `impact` and `reach` take a plugin id. */
export interface Relations {
  readonly explain: (id: string) => Answer<GraphLink>                    // direct links, both directions
  readonly impact: (plugin: string) => Answer<{ readonly plugin: string; readonly because: string }>   // who stops, nearest cause
  readonly path: (from: string, to: string) => Answer<GraphLink>        // one shortest path; empty when none
  readonly cycles: () => Answer<readonly string[]>                       // required dependencies only
  readonly reach: (plugin: string) => Answer<string>                     // capabilities and operations its calls can lead to
}
export interface RelationGraph {
  readonly build: (active: readonly ActivePlugin[], choices: Choices) => Effect.Effect<Relations>
}
