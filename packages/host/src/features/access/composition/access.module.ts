import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { sha256 } from "../adapters/sha256.ts"
import { decide } from "../application/use-cases/decide.ts"
import type { Env } from "../application/decision/run.ts"
import { visible } from "../application/use-cases/visible.ts"
import type { Access } from "../contracts/access.ts"
import type { AccessDecisionPorts } from "./access.contracts.ts"
import { accessDeclaration } from "./access.declaration.ts"

export const accessModule = implement<AccessDecisionPorts>()(accessDeclaration, (dependencies) =>
  Effect.sync(() => {
    const env: Env = { ...dependencies, sha256, facts: new Map(), flows: new Map() }
    const access: Access = Object.freeze({
      authority: (area, plugin) => {
        try {
          const revision = dependencies.rights.revision
          if (revision === undefined) {return undefined}
          const start = revision(area)
          const grants = dependencies.grants.authority({ area, plugin })
          if (!Number.isSafeInteger(start) || start < 0 || grants === undefined) {return undefined}
          let valid = true
          return () => {
            try {return (valid = valid && grants() && revision(area) === start)} catch {valid = false; return false}
          }
        } catch {return undefined}
      },
      decide: (request) => decide(env, request),
      visible: (request, rows) => visible(env, request, rows),
      refresh: (area, facts) => Effect.sync(() => void env.facts.set(area, structuredClone(facts))),
      setFlows: (area, flows) => Effect.sync(() => void env.flows.set(area, structuredClone(flows))),
    } satisfies Access)
    return { instance: access, capabilities: { "extension-foundation/host/access": access } }
  }),
)
