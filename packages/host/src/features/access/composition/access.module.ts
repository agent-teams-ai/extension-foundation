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
      decide: (request) => decide(env, request),
      visible: (request, rows) => visible(env, request, rows),
      refresh: (area, facts) => Effect.sync(() => void env.facts.set(area, structuredClone(facts))),
      setFlows: (area, flows) => Effect.sync(() => void env.flows.set(area, structuredClone(flows))),
    } satisfies Access)
    return { instance: access, capabilities: { "extension-foundation/host/access": access } }
  }),
)
