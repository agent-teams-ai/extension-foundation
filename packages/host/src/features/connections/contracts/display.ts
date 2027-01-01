import type { ConnectionDisplayPolicy as VisibilityPolicy } from "../../commands/contracts/connection.ts"
import type { ViewOpen } from "../../commands/contracts/view-data.ts"
import type { ClaimFacet, ClaimScope } from "./claim.ts"

/** Server-only attachment policy; delivery remains owned by this connection. */
export interface ConnectionDisplayPolicy<Assets> extends VisibilityPolicy {
  /** Trusted application opening, scoped to this single connection. */
  readonly openInstance?: ViewOpen
  readonly assets?: Assets
  /** Trusted application-only opt-in, only when an asset owner is configured. */
  readonly claims?: (facet: ClaimFacet) => void
  readonly claimScope?: ClaimScope
}
