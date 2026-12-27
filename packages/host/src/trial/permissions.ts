import type { Json, Manifest, NeedUse } from "@extension-foundation/core"
import type { Area, Allowed } from "../features/commands/contracts/host.ts"
import type { CapabilityInfo } from "../features/access/contracts/capabilities.ts"
import type { Subject } from "../features/installations/contracts/subject.ts"
import { innerNeed, isFields, neededObject } from "../features/access/index.ts"
import type { TrialAction, TrialQuestion } from "./types.ts"

type ObjectSpec = { readonly type: string; readonly id: readonly string[] }
const specOf = (id: string, manifests: readonly Manifest[], infos: readonly CapabilityInfo[]): { readonly object?: ObjectSpec } | undefined => {
  const capability = infos.find((entry) => entry.id === id)
  if (capability) { return capability }
  const operation = manifests.flatMap((manifest) => manifest.opens.operations).find((entry) => entry.id === id)
  if (!operation) { return undefined }
  return operation.object === undefined || operation.object === "none" ? {} : { object: { type: id, id: operation.object } }
}

/** Resolve only a declared use whose input and object mapping are known for this step. */
function useApproval(use: NeedUse, from: Parameters<typeof innerNeed>[1], manifests: readonly Manifest[], infos: readonly CapabilityInfo[]) {
  const spec = specOf(use.id, manifests, infos)
  if (spec === undefined) { return [] }
  const inner = innerNeed(use, from, spec.object)
  if (inner === "skip") { return [] }
  // A declared concrete mapping which is unknown must never become all objects.
  if (inner.needed === "every" && spec.object !== undefined && use.on !== "every") { return [] }
  return [{ target: use.id, object: inner.needed, next: { target: use.id, outer: inner.known } }]
}

/** Only facts known for this step are simulated. Unknown nested inputs stay questions rather than being broadened. */
export async function approve(
  area: Area, owner: Subject, manifests: readonly Manifest[], input: { readonly action: TrialAction; readonly infos: readonly CapabilityInfo[] },
): Promise<readonly Json[]> {
  const action = input.action
  const roots = "after" in action ? ["host/schedule"] : ["call" in action ? action.call : action.emit]
  const outer = "call" in action ? action.input : "emit" in action ? action.data : {}
  const queue = roots.map((target) => ({ target, outer: isFields(outer) ? outer : {} }))
  const visited = new Set<string>()
  const grants = new Map<string, Allowed[]>()
  while (queue.length && visited.size < 1000) {
    const next = queue.shift()
    if (!next) { break }
    const identity = JSON.stringify(next)
    if (visited.has(identity)) { continue }
    visited.add(identity)
    for (const manifest of manifests) {
      const settings = await area.settings(manifest.id, owner)
      const permission = await area.permissions(manifest.id, owner)
      const wanted = grants.get(manifest.id) ?? []
      grants.set(manifest.id, wanted)
      for (const contribution of manifest.contributes.filter((entry) => entry.target === next.target)) {
        if (permission.items.some((entry) => entry.kind === "takes-part" && entry.contribution === contribution.id)) {
          const spec = specOf(next.target, manifests, input.infos)
          wanted.push({ contribution: contribution.id, target: next.target, object: neededObject(spec?.object, next.outer), lasts: "session" })
        }
        const needs = contribution.uses.flatMap((use) => useApproval(use, { outer: next.outer, settings }, manifests, input.infos))
        wanted.push(...needs.map(({ target, object }): Allowed => ({ contribution: contribution.id, target, object, lasts: "session" })))
        queue.push(...needs.map(({ next: follow }) => follow))
      }
    }
  }
  const simulated: Json[] = []
  for (const [plugin, wanted] of grants) { if (wanted.length) {
    await area.allow(plugin, wanted, owner)
    simulated.push({ plugin, grants: wanted.map(({ contribution, target, object }) => ({
      contribution, target, object: object === "every" ? "every" : { type: object.type, id: [...object.id] },
    })) })
  } }
  return simulated
}

export async function questions(area: Area, owner: Subject): Promise<readonly TrialQuestion[]> {
  const { items } = await area.questions(owner)
  return items.flatMap((question) => question.items.map(({ object }) => ({
    target: question.target, effect: question.effect, object: object === "every" ? "every" : { type: object.type, id: [...object.id] },
    ...(question.sends === undefined ? {} : { sends: question.sends }),
  })))
}
