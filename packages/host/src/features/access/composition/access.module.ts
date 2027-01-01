import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { sha256 } from "../adapters/sha256.ts"
import { decide } from "../application/use-cases/decide.ts"
import type { Env } from "../application/decision/run.ts"
import { visible } from "../application/use-cases/visible.ts"
import type { Access, AccessRequest } from "../contracts/access.ts"
import type { AccessDecisionPorts } from "./access.contracts.ts"
import { accessDeclaration } from "./access.declaration.ts"

/** Check the participant again at the point where its proof is used. */
const matchesContribution = (request: AccessRequest, contribution: string): boolean =>
  request.caller?.contribution === contribution

export const accessModule = implement<AccessDecisionPorts>()(accessDeclaration, (dependencies) =>
  Effect.sync(() => {
    const env: Env = { ...dependencies, sha256, facts: new Map(), flows: new Map() }
    const proofs = new WeakMap<() => boolean, { readonly area: string; readonly plugin: string; readonly root: string; readonly contribution: string; readonly installationId: string; readonly subject: string; readonly use: (id: string) => ReturnType<typeof dependencies.grants.use> }>()
    const access: Access = Object.freeze({
      authority: ({ area, plugin, root, contribution, installationId, subject }) => {
        try {
          const revision = dependencies.rights.revision
          if (revision === undefined) {return}
          const start = revision(area)
          const grants = dependencies.grants.authority({ area, plugin }, root)
          if (!Number.isSafeInteger(start) || start < 0 || grants === undefined) {return}
          let valid = true
          const current = () => {
            try {return (valid = valid && grants() && revision(area) === start)} catch {valid = false; return false}
          }
          proofs.set(current, { area, plugin, root, contribution, installationId, subject: JSON.stringify([subject.kind, subject.id, subject.for ?? null]), use: grants.use })
          return current
        } catch {return}
      },
      decide: (request, authority) => {
        if (authority === undefined) {return decide(env, request)}
        const proof = proofs.get(authority)
        const denied = { allowed: false, retry: "never", reason: "authority" } as const
        if (proof === undefined || proof.area !== request.area || proof.plugin !== request.caller?.plugin ||
            proof.root !== request.cause.root) {return Effect.succeed(denied)}
        if (!matchesContribution(request, proof.contribution) || proof.installationId !== request.installationId ||
            proof.subject !== JSON.stringify([request.cause.subject.kind, request.cause.subject.id, request.cause.subject.for ?? null]) || !authority()) {return Effect.succeed(denied)}
        return decide(env, request, proof)
      },
      visible: (request, rows) => visible(env, request, rows),
      refresh: (area, facts) => Effect.sync(() => void env.facts.set(area, structuredClone(facts))),
      setFlows: (area, flows) => Effect.sync(() => void env.flows.set(area, structuredClone(flows))),
    } satisfies Access)
    return { instance: access, capabilities: { "extension-foundation/host/access": access } }
  }),
)
