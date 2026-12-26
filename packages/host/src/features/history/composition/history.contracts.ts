import { defineContract } from "@get-modular/assembly"
import type { History, PluginHistory } from "../contracts/history.ts"

export const HistoryContract = defineContract<History>()({ id: "extension-foundation/host/history", revision: 1 })
export const PluginHistoryContract = defineContract<PluginHistory>()({ id: "extension-foundation/host/plugin-history", revision: 1 })
