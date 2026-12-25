import { group } from "@get-modular/effect"
import { callsModule } from "./calls.module.ts"

export const callsGroup = group("extension-foundation/host/calls", [callsModule])
