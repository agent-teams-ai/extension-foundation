import { canonicalJson, compareSchemas } from "@extension-foundation/core"
import type { Json, Manifest, ManifestContribution, ManifestEvent, ManifestItem, ManifestOperation, ManifestPlace, ManifestState } from "@extension-foundation/core"
export interface Affected {
  readonly plugin: string; readonly contribution: string; readonly target: string; readonly reason: "removed" | "changed"
}

type Definition = { readonly kind: "operation"; readonly value: ManifestOperation }
  | { readonly kind: "place" | "item"; readonly value: ManifestPlace | ManifestItem }
  | { readonly kind: "event"; readonly value: ManifestEvent }
  | { readonly kind: "state"; readonly value: ManifestState }
const definitions = (manifest: Manifest): Definition[] => [
  ...manifest.opens.operations.map((value) => ({ kind: "operation" as const, value })),
  ...manifest.opens.places.map((value) => ({ kind: "place" as const, value })),
  ...manifest.opens.items.map((value) => ({ kind: "item" as const, value })),
  ...manifest.opens.events.map((value) => ({ kind: "event" as const, value })),
  ...manifest.state.map((value) => ({ kind: "state" as const, value })),
]
const same = (a: Json | undefined, b: Json | undefined): boolean =>
  a === undefined || b === undefined ? a === b : canonicalJson(a) === canonicalJson(b)
const breaks = (a: Definition, b: Definition, row: ManifestContribution, id: string): boolean => {
  if (a.kind === "operation" && b.kind === "operation") {
    const input = compareSchemas(a.value.input, b.value.input)
    const output = compareSchemas(a.value.output, b.value.output)
    const participates = row.target === id
    return input.input === "breaking" || output.output === "breaking" || (participates && (
      input.output === "breaking" || output.input === "breaking" || !b.value.allow.some((action) => action === row.action)))
  }
  if ((a.kind === "place" || a.kind === "item") && (b.kind === "place" || b.kind === "item")) {
    return compareSchemas(a.value.input, b.value.input).output === "breaking"
  }
  if (a.kind === "event" && b.kind === "event") {return compareSchemas(a.value.data, b.value.data).output === "breaking"}
  if (a.kind === "state" && b.kind === "state") {return compareSchemas(a.value.value, b.value.value).output === "breaking"
    || !same(a.value.key, b.value.key) || !b.value.allow.includes("read")}
  return true
}
const order = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0

/** Only explicit contribution edges are inspected. Active/waiting plugin selection belongs to commands. */
export function affected(before: Manifest, after: Manifest, others: readonly Manifest[]): readonly Affected[] {
  const old = new Map(definitions(before).map((entry) => [entry.value.id, entry]))
  const next = definitions(after)
  const result: Affected[] = []
  for (const plugin of others) {for (const contribution of plugin.contributes) {
    for (const id of new Set([contribution.target, ...contribution.uses.map((use) => use.id)])) {
      if (!id.startsWith(`${before.id}/`)) {continue}
      const was = old.get(id)
      if (was === undefined) {continue}
      const now = next.filter((entry) => entry.value.id === id || entry.value.renamedFrom?.includes(id) === true)
      const found = now.at(0)
      const reason = found === undefined ? "removed" : now.length !== 1 || breaks(was, found, contribution, id) ? "changed" : undefined
      if (reason !== undefined) {result.push({ plugin: plugin.id, contribution: contribution.id, target: id, reason })}
    }
  }}
  return result.toSorted((a, b) => order(a.plugin, b.plugin) || order(a.contribution, b.contribution) || order(a.target, b.target))
}
