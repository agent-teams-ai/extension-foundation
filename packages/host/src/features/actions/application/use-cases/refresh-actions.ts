import type { EffectKind, Manifest } from "@extension-foundation/core"
import { planActions } from "../../domain/participants.ts"
import type { ActionPlan, Participant, PlanChoices, PlannedOperation } from "../../domain/participants.ts"
import { effectOf, effectOfUses } from "../../domain/effect-rank.ts"
import { accessFacts } from "../../domain/facts.ts"
import { matcher } from "../operation/values.ts"
import type { Matches } from "../operation/values.ts"
import type { Capabilities } from "../ports/access.ts"

export interface CollectAdmission { readonly policy: string; current: boolean }

export interface ReadyOperation extends PlannedOperation {
  readonly effect: EffectKind
  readonly strict: boolean
  readonly input: Matches
  readonly output: Matches
  readonly policy: string
  readonly admission: { current: boolean }
  readonly collectOwner?: CollectAdmission
  readonly collectAdmissions?: ReadonlyMap<string, CollectAdmission>
  readonly collectEffects?: ReadonlyMap<string, EffectKind>
}

export interface ReadySet {
  readonly plan: ActionPlan
  readonly operations: ReadonlyMap<string, ReadyOperation>
  readonly events: ReadonlyMap<string, Matches>
  /** Live admission for listeners retained by a delivery across asynchronous work. */
  readonly listeners: Map<Participant, string>
  /** Swapped with the plan in one step, so that no delivery sees one without the other. */
  readonly idle: ReadonlySet<string>
}

export type Sets = Map<string, ReadySet>

type InstallationBinding = { readonly plugin: string; readonly installationId: string }
const ready = (plan: ActionPlan, capabilities: Capabilities, input: { readonly manifests: readonly Manifest[]; readonly installations: readonly InstallationBinding[]; readonly previous: ReadySet | undefined }): Map<string, ReadyOperation> => {
  const { manifests, installations, previous } = input
  const effects = new Map(capabilities.list().map((c) => [c.id, c.effect]))
  const sources = { operations: plan.operations, observers: plan.observers, capability: (id: string) => effects.get(id) }
  return new Map(
    [...plan.operations].map(([id, operation]) => {
      const effect = effectOf(id, sources)
      const { declared } = operation
      const strict = effect === "send" || effect === "run" || declared.onWrapError === "stop"
      const plugins = new Set([operation.handler, operation.replacement, ...operation.checks, ...operation.wraps, ...operation.collects]
        .filter((entry) => entry !== undefined).map((entry) => entry.plugin))
      const relevant = manifests.filter((manifest) => plugins.has(manifest.id) || manifest.opens.operations.some((entry) => entry.id === id))
      const policy = JSON.stringify({ operation, effect, manifests: relevant,
        installations: installations.filter((entry) => relevant.some((manifest) => manifest.id === entry.plugin)) })
      const prior = previous?.operations.get(id)
      const owner = manifests.find((manifest) => manifest.opens.operations.some((entry) => entry.id === id))
      const ownerPolicy = JSON.stringify({ declared, installation: installations.find((entry) => entry.plugin === owner?.id) })
      const ownerAdmission = prior?.collectOwner?.current === true && prior.collectOwner.policy === ownerPolicy
        ? prior.collectOwner : { policy: ownerPolicy, current: true }
      const collectEffects = new Map(operation.collects.map((entry) => [entry.id, effectOfUses(entry.uses, sources)] as const))
      const collectAdmissions = new Map(operation.collects.map((entry) => {
        const entryPolicy = JSON.stringify({ entry, effect: collectEffects.get(entry.id), manifest: manifests.find((manifest) => manifest.id === entry.plugin),
          installation: installations.find((installation) => installation.plugin === entry.plugin) })
        const priorAdmission = prior?.collectAdmissions?.get(entry.id)
        return [entry.id, priorAdmission?.current === true && priorAdmission.policy === entryPolicy
          ? priorAdmission : { policy: entryPolicy, current: true }] as const
      }))
      return [id, { ...operation, effect, strict, policy, admission: { current: true },
        ...(declared.allow.includes("collect") ? { collectOwner: ownerAdmission, collectAdmissions, collectEffects } : {}),
        input: matcher(declared.input), output: matcher(declared.output) }]
    }),
  )
}

const listenersOf = (plan: ActionPlan, manifests: readonly Manifest[], previous: ReadySet | undefined, installations: readonly InstallationBinding[]) => {
  const retained = new Map([...(previous?.listeners ?? [])].map(([entry, policy]) => [entry.id, { entry, policy }]))
  const listeners = new Map<Participant, string>()
  const observers = new Map([...plan.observers].map(([target, entries]) => [target, entries.map((entry) => {
    const policy = JSON.stringify({ entry, manifest: manifests.find((manifest) => manifest.id === entry.plugin),
      installationId: installations.find((installed) => installed.plugin === entry.plugin)?.installationId,
      target: plan.events.get(target) ?? plan.operations.get(target) })
    const old = retained.get(entry.id)
    const listener = old?.policy === policy ? old.entry : entry
    listeners.set(listener, policy)
    return listener
  })]))
  return { listeners, plan: { ...plan, observers } }
}

/** Computes all facts before changing admission. Publication belongs to the composition boundary. */
export function refreshActions(
  state: { readonly sets: Sets; readonly capabilities: Capabilities; readonly applicationEvents: readonly string[]; readonly applicationCollections: readonly import("../../domain/application-collections.ts").ApplicationCollection[] },
  area: string,
  installed: {
    readonly installations: readonly InstallationBinding[]
    readonly manifests: readonly Manifest[]
    readonly choices: PlanChoices
    readonly idle: ReadonlySet<string>
  },
) {
  const { manifests, choices } = installed
  const installations = installed.installations.toSorted((a, b) => a.plugin < b.plugin ? -1 : a.plugin > b.plugin ? 1 : 0)
  for (const manifest of manifests) {
    const identities = installations.filter((entry) => entry.plugin === manifest.id)
    const identity = identities.at(0)
    if (identities.length !== 1 || identity === undefined || typeof identity.installationId !== "string" || identity.installationId.length === 0) {
      throw Object.assign(new Error("missing action installation binding"), { code: "actions.installation-unavailable" })
    }
  }
  const plan = planActions(manifests, choices, state.applicationCollections)
  const events = new Map([...plan.events].map(([id, event]) => [id, matcher(event.data)]))
  const previous = state.sets.get(area)
  const operations = ready(plan, state.capabilities, { manifests, installations, previous })
  const known = new Map(state.capabilities.list().map((capability) => [capability.id, capability]))
  const facts = accessFacts({
    installations,
    plan,
    manifests,
    applicationEvents: state.applicationEvents,
    effects: (id) => known.get(id)?.effect,
    importance: (id) => (known.get(id)?.importance === "ordinary" ? "ordinary" : "important"),
  })
  for (const [id, operation] of operations) {
    const retained = previous?.operations.get(id)
    if (retained?.admission.current === true && retained.policy === operation.policy) {
      operations.set(id, retained)
    }
  }
  const observed = listenersOf(plan, manifests, previous, installations)
  const set = { ...observed, events, idle: new Set(installed.idle), operations }
  return { conflicts: plan.conflicts, facts, set }
}
