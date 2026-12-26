import { Effect } from "effect"
import type { Access } from "../contracts/access.ts"

/** The permission check until the permission step: everything is allowed. Never for real users. */
export const testAllowAll: Access = Object.freeze({
  decide: () => Effect.succeed({ allowed: true as const, limits: [], objects: "every" as const }),
  visible: (_request, rows) => Effect.succeed(rows.map(() => true)),
  refresh: () => Effect.void,
  setFlows: () => Effect.void,
} satisfies Access)
