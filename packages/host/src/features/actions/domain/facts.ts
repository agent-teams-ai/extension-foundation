import type { EffectKind, JsonSchema, Manifest, ManifestContribution, ManifestObject, NeedUse } from "@extension-foundation/core"
import { effectOf, importanceOf, SETTINGS } from "./effect-rank.ts"
import type { Importance } from "./effect-rank.ts"
import type { ActionPlan, PlannedOperation } from "./participants.ts"

export interface Caller {
  readonly plugin: string
  readonly version: string
  readonly contribution: string
}
export interface TargetObject {
  readonly type: string
  readonly id: readonly string[]
}
export interface Target {
  readonly id: string
  readonly kind: "operation" | "event" | "state"
  readonly plugin?: string
  readonly effect: EffectKind
  readonly importance: Importance
  readonly object?: TargetObject
  readonly readOnly?: true
  /** Of an operation: its input, so that a check ahead knows whether it knows all of it. */
  readonly input?: JsonSchema
  readonly needs: readonly { readonly caller: Caller; readonly use: NeedUse }[]
}

export interface FactSources {
  readonly installations: readonly { readonly plugin: string; readonly installationId: string }[]
  readonly plan: ActionPlan
  readonly manifests: readonly Manifest[]
  readonly applicationEvents: readonly string[]
  readonly effects: (id: string) => EffectKind | undefined
  readonly importance: (id: string) => Importance
}

// What the `ctx` of the contribution is built from: a handler of an own operation that declares uses gets those.
const usesOf = (manifest: Manifest, entry: ManifestContribution): readonly NeedUse[] => {
  const operation = entry.action === "handle" ? manifest.opens.operations.find(({ id }) => id === entry.target) : undefined
  return operation !== undefined && operation.uses.length > 0 ? operation.uses : entry.uses
}

// A read target of its own: no code runs when it is read or emitted.
const readTarget = ({ id, kind, plugin, object }: {
  readonly id: string
  readonly kind: "event" | "state"
  readonly plugin?: string
  readonly object?: ManifestObject
}): Target => ({
  id,
  kind,
  ...(plugin === undefined ? {} : { plugin }),
  effect: "read",
  importance: "ordinary",
  ...(object === undefined ? {} : { object: { type: object.type ?? id, id: object.id } }),
  needs: [],
})

const operationTarget = (
  sources: FactSources,
  operation: PlannedOperation,
  needs: Target["needs"],
): Target => {
  const { id, input, object, readOnly } = operation.declared
  const { operations } = sources.plan
  const plugin = sources.manifests.find((m) => m.opens.operations.some((o) => o.id === id))?.id
  return {
    id,
    kind: "operation",
    input,
    ...(plugin === undefined ? {} : { plugin }),
    effect: effectOf(id, { operations, capability: sources.effects }),
    ...(readOnly === true ? { readOnly } : {}),
    importance: importanceOf(id, { operations, capability: sources.importance }),
    // The fields of the object have no type of their own, so the operation is the type.
    ...(object === undefined || object === "none" ? {} : { object: { type: id, id: object } }),
    needs,
  }
}

/** What the decision about access has to know of one area. */
export function accessFacts(sources: FactSources) {
  const { plan, manifests } = sources
  const contributions = manifests.flatMap((manifest) => manifest.contributes.map((entry) => ({
    caller: { plugin: manifest.id, version: manifest.version, contribution: entry.id },
    action: entry.action,
    target: entry.target,
    uses: usesOf(manifest, entry),
    needs: manifest.needs,
  })))
  const usesById = new Map(contributions.map((entry) => [entry.caller.contribution, entry]))
  const needsOf = ({ handler, replacement }: PlannedOperation): Target["needs"] => {
    const answerer = replacement ?? handler
    const entry = answerer === undefined ? undefined : usesById.get(answerer.id)
    // The settings are read, not called: there is nothing to grant.
    return entry === undefined
      ? []
      : entry.uses.filter(({ id }) => id !== SETTINGS).map((use) => ({ caller: entry.caller, use }))
  }
  const targets: readonly Target[] = [
    ...[...plan.operations.values()].map((operation) => operationTarget(sources, operation, needsOf(operation))),
    ...manifests.flatMap((manifest) => [
      ...manifest.opens.events.map((event) => readTarget({ ...event, kind: "event", plugin: manifest.id })),
      ...manifest.state.filter(({ allow }) => allow.includes("read"))
        .map((state) => readTarget({ ...state, kind: "state", plugin: manifest.id })),
    ]),
    ...sources.applicationEvents.map((id) => readTarget({ id, kind: "event" })),
  ]
  return { installations: sources.installations, targets, contributions }
}
