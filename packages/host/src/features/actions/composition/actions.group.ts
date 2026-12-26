import { group } from "@get-modular/effect"
import { actionsModule } from "./actions.module.ts"

export const actionsGroup = group("extension-foundation/host/actions", [actionsModule])
