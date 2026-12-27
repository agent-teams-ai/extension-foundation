// What composition tests put in the place of modules they are not about.
import { declareModule } from "@get-modular/assembly"
import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import type { Access } from "../../src/features/access/contracts/access.ts"
import { RightsContract } from "../../src/features/rights/composition/rights.contracts.ts"
import type { Rights } from "../../src/features/rights/contracts/rights.ts"
import type { RunningPorts } from "../../src/features/running/composition/running.contracts.ts"

/** A decision that allows everything. */
export const openAccess: Access = Object.freeze({
  decide: () => Effect.succeed({ allowed: true as const, limits: [], objects: "every" as const }),
  visible: (_request, rows) => Effect.succeed(rows.map(() => true)),
  refresh: () => Effect.void,
  setFlows: () => Effect.void,
} satisfies Access)

export const rightsDeclaration = declareModule({
  moduleId: "extension-foundation/host/rights",
  implementationId: "extension-foundation/host/rights/memory",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [RightsContract.provide()],
  slots: [],
})

const rights: Rights = Object.freeze({
  may: async (_subject, _area, questions) => questions.map(() => false),
  containers: async () => [],
  background: async (_area, _plugin, installedBy) => installedBy,
} satisfies Rights)

export const rightsModule = implement<RunningPorts>()(rightsDeclaration, () =>
  Effect.succeed({ instance: rights, capabilities: { "extension-foundation/host/rights": rights } }))

export { scheduleModule, scheduleDeclaration } from "./schedule.ts"
