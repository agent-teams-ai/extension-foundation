import { group } from "@get-modular/effect"
import { commandsModule } from "./commands.module.ts"

export const commandsGroup = group("extension-foundation/host/commands", [commandsModule])
