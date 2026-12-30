import { canonicalJson } from "@extension-foundation/core"
import type { Json, ManifestState } from "@extension-foundation/core"
import { Effect } from "effect"
import { Value } from "typebox/value"
import { jsonCopy, withinLimit } from "../../domain/json.ts"
import type { Dependencies, StateRecord, StorageFailure } from "../ports/changes.ts"

export const rowId = (record: StateRecord): string => canonicalJson([record.owner, record.item])
const object = (value: Json): value is { readonly [key: string]: Json } => typeof value === "object" && value !== null && !Array.isArray(value)
const addressFits = (state: ManifestState, record: StateRecord): boolean => {
  if (state.key === undefined) {return record.item === "" && (state.for === "everyone" ? record.owner === "" : record.owner.startsWith("person:") || record.owner.startsWith("agent:") || record.owner.startsWith("service:"))}
  const key: unknown = JSON.parse(record.item)
  if (!Value.Check(state.key, key)) {return false}
  const copy = jsonCopy(key)
  if (canonicalJson(copy) !== record.item) {return false}
  if (state.for === "everyone") {return record.owner === ""}
  if (state.for === "person") {return /^(person|agent|service):.+/.test(record.owner)}
  if (!object(copy) || state.object?.type === undefined) {return false}
  const fields = new Map(Object.entries(copy))
  const values = state.object.id.map((field) => fields.get(field))
  if (values.some((value) => value === undefined)) {return false}
  return record.owner === `${state.object.type}:${canonicalJson(values.map((value) => value ?? null))}`
}
export function integrity(deps: Dependencies, state: ManifestState, rows: readonly StateRecord[]): Effect.Effect<void, StorageFailure> {
  return Effect.try({ try: () => {
    const seen = new Set<string>()
    for (const row of rows) {
      const id = rowId(row)
      if (row.state !== state.id || seen.has(id) || !addressFits(state, row) || !withinLimit(row.value) || !Value.Check(state.value, row.value)) {
        throw new Error("invalid source")
      }
      seen.add(id)
    }
  }, catch: () => deps.storageFailure({ code: "migration-source-invalid", state: state.id }) })
}
