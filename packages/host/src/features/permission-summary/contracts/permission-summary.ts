import type { EffectKind, Json, ManifestAction, NeedUse } from "@extension-foundation/core"
import type { ActivePlugin } from "../../actions/contracts/actions.ts"
import type { Choices } from "../../installations/contracts/installations.ts"

export type PermissionItem =
  | { readonly kind: "need"; readonly contribution: string; readonly target: string; readonly effect: EffectKind; readonly importance: "ordinary" | "important"; readonly optional: boolean; readonly on?: NeedUse["on"]; readonly only?: Json; readonly why?: string }
  | { readonly kind: "secret"; readonly name: string; readonly to: readonly string[] }            // { setting } is written "setting:<name>=<default>"
  | { readonly kind: "flow"; readonly target: string; readonly reads: readonly string[]; readonly sends: readonly string[] }
  | { readonly kind: "takes-part"; readonly contribution: string; readonly action: ManifestAction; readonly target: string }
  | { readonly kind: "opens"; readonly operation: string; readonly effect: EffectKind; readonly importance: "ordinary" | "important"; readonly readOnly: boolean }
  | { readonly kind: "background"; readonly contribution: string; readonly everyMs: number }
export interface PermissionSummary {
  readonly of: (active: readonly ActivePlugin[], choices: Choices) => ReadonlyMap<string, readonly PermissionItem[]>   // by plugin, sorted
  readonly grown: (before: readonly PermissionItem[], after: readonly PermissionItem[]) => readonly PermissionItem[]    // the items of `after` that `before` did not cover
}
