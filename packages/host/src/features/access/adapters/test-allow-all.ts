import { Effect } from "effect"
import type { Access } from "../contracts/access.ts"

/** The permission check until the permission step: everything is allowed. Never for real users. */
export const testAllowAll: Access = Object.freeze({ decide: () => Effect.succeed("allowed" as const) })
