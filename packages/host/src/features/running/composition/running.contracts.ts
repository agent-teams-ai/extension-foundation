import { defineContract } from "@get-modular/assembly"
import type { Running } from "../contracts/running.ts"

export const RunningContract = defineContract<Running>()({ id: "extension-foundation/host/running", revision: 1 })
