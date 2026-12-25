import { defineContract } from "@get-modular/assembly"
import type { Calls } from "../contracts/calls.ts"

export const CallsContract = defineContract<Calls>()({ id: "extension-foundation/host/calls", revision: 1 })
