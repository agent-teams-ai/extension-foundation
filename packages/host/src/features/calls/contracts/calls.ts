import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { AccessRequest } from "../../access/contracts/access.ts"
import type { CallFailed } from "../../plugin-instance/contracts/errors.ts"

export interface Calls { readonly call: (request: AccessRequest) => Effect.Effect<Json, CallFailed> }
