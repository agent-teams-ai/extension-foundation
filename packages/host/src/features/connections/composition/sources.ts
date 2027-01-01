import { canonicalJson } from "@extension-foundation/core"
import { Effect } from "effect"
import type { AuthorizedItem, ResolvedSource, ViewOpen } from "../../commands/contracts/view.ts"
import { HostError } from "../../commands/contracts/host-error.ts"
import { newReference } from "../adapters/reference.ts"

interface Binding { readonly reference: string; readonly item: AuthorizedItem }
const keyOf = (source: ResolvedSource): string => canonicalJson({ ...source })
/** Attachment-local map. Tokens never enter manifests, diagnostics or storage. */
export function sourceReferences(scope?: { readonly selected: AuthorizedItem; readonly opening: ViewOpen }) {
  const bindings = new Map<string, Binding>()
  const sourceKeys = new Map<string, string>()
  const observed = new Map<string, Set<string>>()
  const revoked = new Set<(reference: string) => void>()
  const forget = (reference: string): void => {
    const prior = bindings.get(reference)
    if (prior !== undefined) {sourceKeys.delete(keyOf(prior.item.source))}
    bindings.delete(reference)
    if (prior !== undefined) {for (const listener of revoked) { listener(reference) }}
  }
  const project = (place: string, items: readonly AuthorizedItem[]) => {
    if (scope !== undefined) {
      const same = keyOf(scope.selected.source)
      items = place === scope.opening.place && scope.opening.current()
        ? items.filter((item) => keyOf(item.source) === same) : []
    }
    if (!observed.has(place) && observed.size >= 1000) {throw new HostError("limited", undefined, "limited", "later")}
    const current = new Set(items.map((item) => keyOf(item.source)))
    const retained = new Set([...observed.entries()].filter(([name]) => name !== place).flatMap(([, keys]) => [...keys]))
    for (const key of current) {retained.add(key)}
    if (retained.size > 10000) {throw new HostError("limited", undefined, "limited", "later")}
    // Refuse before changing either the observations or any already issued reference.
    observed.set(place, current)
    for (const [key, reference] of sourceKeys) {if (!retained.has(key)) {forget(reference)}}
    return items.map((item) => {
      const key = keyOf(item.source)
      let reference = sourceKeys.get(key)
      if (reference === undefined) {
        reference = newReference()
        sourceKeys.set(key, reference)
      }
      bindings.set(reference, { reference, item })
      const { source: _source, ...description } = item
      return { ...description, from: { reference } }
    })
  }
  const resolve = (reference: string) => Effect.suspend(() => {
    const found = bindings.get(reference)
    return found === undefined || (scope !== undefined && !scope.opening.current()) ? Effect.fail(new HostError("unavailable", undefined, "unavailable", "later")) : Effect.succeed(found.item)
  })
  return {
    project, resolve,
    instance: scope?.opening,
    current: (reference: string): boolean => bindings.has(reference) && (scope === undefined || scope.opening.current()),
    onRevoked: (listener: (reference: string) => void): (() => void) => { revoked.add(listener); return () => { revoked.delete(listener) } },
    clear: (): void => { for (const reference of Array.from(bindings.keys())) {forget(reference);} sourceKeys.clear(); observed.clear() },
  }
}
