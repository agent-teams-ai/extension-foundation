import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { accessFacts, planActions } from "../../actions/composition/actions.contracts.ts"
import { grown } from "../domain/growth.ts"
import { itemsOf } from "../domain/items.ts"
import type { PermissionSummary } from "../contracts/permission-summary.ts"
import type { PermissionSummaryPorts } from "./permission-summary.contracts.ts"
import { permissionSummaryDeclaration } from "./permission-summary.declaration.ts"

export const permissionSummaryModule = implement<PermissionSummaryPorts>()(permissionSummaryDeclaration, ({ capabilities }) =>
  Effect.sync(() => {
    const summary: PermissionSummary = Object.freeze({
      of: (active, choices) => {
        const manifests = active.map(({ manifest }) => manifest)
        const plan = planActions(manifests, choices)
        const known = new Map(capabilities.list().map((capability) => [capability.id, capability]))
        // Events of the application only add read targets, which no item is made of.
        const facts = accessFacts({
          plan,
          manifests,
          installations: active.map(({ installation }) => ({ plugin: installation.key.plugin, installationId: installation.installationId })),
          applicationEvents: [],
          effects: (id) => known.get(id)?.effect,
          importance: (id) => known.get(id)?.importance ?? "important",
        })
        return itemsOf({ manifests, plan, facts, capabilities: known })
      },
      grown,
    } satisfies PermissionSummary)
    return { instance: summary, capabilities: { "extension-foundation/host/permission-summary": summary } }
  }),
)
