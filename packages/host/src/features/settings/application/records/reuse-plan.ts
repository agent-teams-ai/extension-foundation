import { canonicalJson } from "@extension-foundation/core"
import type { Json, ManifestSetting } from "@extension-foundation/core"
import { originOf } from "../../domain/addresses.ts"
import { fitting } from "../../domain/values.ts"
import type { SettingsRecord } from "../../domain/values.ts"

export interface Transfer {
  readonly operation: string
  readonly source: { readonly id: string; readonly revision: number }
  readonly target: string
}
export interface TransferWitness {
  readonly binding: { readonly operation: string; readonly choice: string }
  readonly source: { readonly id: string; readonly revision: number; readonly digest: string; readonly data: string }
  readonly target: string
}
export interface ReuseRow { readonly key: string; readonly revision: number; readonly record: SettingsRecord }

/** No ownership inference, schema projection or secret/reference inheritance. */
export function copiedRecord(row: ReuseRow, transfer: Transfer, declared: readonly ManifestSetting[]): SettingsRecord | undefined {
  if (row.record.closed !== true || row.record.pending !== undefined || (row.record.retired?.length ?? 0) > 0 || Object.keys(row.record.secrets).length > 0) {return undefined}
  const parts = row.key.split("/")
  const owner = decodeURIComponent(parts.at(-2)!)
  const scope = owner === "everyone" ? "everyone" : owner.startsWith("person:") ? "person" : undefined
  if (scope === undefined) {return undefined}
  const addresses = new Set(declared.flatMap((setting) => setting.kind === "secret"
    ? setting.sendTo.flatMap((to) => typeof to === "string" ? [] : [to.setting]) : []))
  const values = new Map<string, Json>()
  for (const [name, value] of Object.entries(row.record.values)) {
    const setting = declared.find((entry) => entry.name === name)
    const fitted = setting?.kind === "value" ? fitting(setting, value) : undefined
    if (setting?.kind !== "value" || setting.for !== scope || fitted === undefined || (addresses.has(name) && originOf(fitted) === undefined)) {return undefined}
    values.set(name, fitted)
  }
  return { values: Object.fromEntries(values), secrets: {}, reuse: {
    operation: transfer.operation, source: transfer.source.id, archiveRevision: transfer.source.revision, sourceRevision: row.revision,
  } }
}

export function sameCopy(record: SettingsRecord, wanted: SettingsRecord): boolean {
  if (record.closed === true || record.pending !== undefined || (record.retired?.length ?? 0) > 0 || Object.keys(record.secrets).length > 0) {return false}
  try {
    return canonicalJson(record.values) === canonicalJson(wanted.values) && canonicalJson(record.reuse ?? null) === canonicalJson(wanted.reuse ?? null)
  } catch { return false }
}
