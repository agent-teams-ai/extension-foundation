import type { PluginFile as CorePluginFile } from "@extension-foundation/core"
import type { Area, AssetDelivery, ConnectionDisplayPolicy, PluginFile, Subject } from "../../src/index.ts"
import type { ConnectionDisplayPolicy as CommandVisibility } from "../../src/features/commands/contracts/connection.ts"

declare const area: Area
declare const by: Subject
declare const assets: AssetDelivery
declare const coreFile: CorePluginFile
const file: PluginFile = coreFile
const display: ConnectionDisplayPolicy = { assets }
void area.connect(by, () => {}, display)
// @ts-expect-error commands visibility has no authority to configure asset delivery
const commandPolicy: CommandVisibility = { assets }
// @ts-expect-error delivery needs a real scoped owner, not a boolean switch
const invalid: ConnectionDisplayPolicy = { assets: true }
void [file, commandPolicy, invalid]
