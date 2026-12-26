import { group } from "@get-modular/effect"
import { guardedStatesModule } from "./guarded-states.module.ts"

export const guardedStatesGroup = group("extension-foundation/host/guarded-states", [guardedStatesModule])
