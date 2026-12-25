import { defineContract } from "@get-modular/assembly"
import type { Actions } from "../contracts/actions.ts"

export const ActionsContract = defineContract<Actions>()({ id: "extension-foundation/host/actions", revision: 1 })
