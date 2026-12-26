import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import type { PluginHistory } from "../../history/contracts/history.ts"
import type { Rights } from "../../rights/contracts/rights.ts"
import type { RunningPorts } from "./running.contracts.ts"
import { standInPluginHistoryDeclaration, standInRightsDeclaration } from "./temporary-stand-ins.declaration.ts"

// TEMPORARY, a debt of the card that wires the Host: rights and the history lines come from the application.
/** Grants nothing; it only answers that background work runs as who installed the plugin. */
const rights: Rights = Object.freeze({
  may: async (_subject, _area, questions) => questions.map(() => false),
  containers: async () => [],
  background: async (_area, _plugin, installedBy) => installedBy,
} satisfies Rights)

/** Keeps no line: `history` works on its open activities alone. */
const pluginHistory: PluginHistory = Object.freeze({
  append: async () => {},
  query: async () => [],
  prune: async () => {},
} satisfies PluginHistory)

export const standInRightsModule = implement<RunningPorts>()(standInRightsDeclaration, () =>
  Effect.succeed({ instance: rights, capabilities: { "extension-foundation/host/rights": rights } }),
)
export const standInPluginHistoryModule = implement<RunningPorts>()(standInPluginHistoryDeclaration, () =>
  Effect.succeed({
    instance: pluginHistory,
    capabilities: { "extension-foundation/host/plugin-history": pluginHistory },
  }),
)
