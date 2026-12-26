import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import type { History } from "../../history/contracts/history.ts"
import type { Rights } from "../../rights/contracts/rights.ts"
import type { RunningPorts } from "./running.contracts.ts"
import { standInHistoryDeclaration, standInRightsDeclaration } from "./temporary-stand-ins.declaration.ts"

// TEMPORARY, a debt of the card that wires the Host: rights and history come from the application and from `history`.
/** Grants nothing; it only answers that background work runs as who installed the plugin. */
const rights: Rights = Object.freeze({
  may: async (_subject, _area, questions) => questions.map(() => false),
  containers: async () => [],
  background: async (_area, _plugin, installedBy) => installedBy,
} satisfies Rights)

const history: History = Object.freeze({
  start: () => Effect.void,
  finish: () => Effect.succeed({ done: [] }),
  decided: () => Effect.void,
  activities: () => Effect.succeed([]),
} satisfies History)

export const standInRightsModule = implement<RunningPorts>()(standInRightsDeclaration, () =>
  Effect.succeed({ instance: rights, capabilities: { "extension-foundation/host/rights": rights } }),
)
export const standInHistoryModule = implement<RunningPorts>()(standInHistoryDeclaration, () =>
  Effect.succeed({ instance: history, capabilities: { "extension-foundation/host/history": history } }),
)
