import type { Context } from "effect"
import { openInstanceOwner } from "../adapters/instance-owner.ts"
import type { Build, InstanceOwner } from "../application/ports/instance.ts"
import { failures } from "../composition/failures.ts"

/** An independent TEST owner using the same native build scope and failure mapping as Running. */
export function createInstanceOwner(build: Build, context: Context.Context<never>): InstanceOwner {
  return openInstanceOwner(build, context, failures)
}
