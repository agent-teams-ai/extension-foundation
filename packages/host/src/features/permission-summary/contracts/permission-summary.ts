import type { PermissionItem } from "./items.ts"
import type { ActivePlugin } from "../../actions/contracts/actions.ts"
import type { Choices } from "../../installations/contracts/installations.ts"

export type { PermissionItem } from "./items.ts"

export interface PermissionSummary {
  readonly of: (active: readonly ActivePlugin[], choices: Choices) => ReadonlyMap<string, readonly PermissionItem[]>   // by plugin, sorted
  readonly grown: (before: readonly PermissionItem[], after: readonly PermissionItem[]) => readonly PermissionItem[]    // the items of `after` that `before` did not cover
}
