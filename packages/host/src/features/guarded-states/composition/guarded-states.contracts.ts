import { defineContract } from "@get-modular/assembly"
import type { GuardedStates } from "../contracts/guarded-states.ts"

export const GuardedStatesContract = defineContract<GuardedStates>()({ id: "extension-foundation/host/guarded-states", revision: 1 })
