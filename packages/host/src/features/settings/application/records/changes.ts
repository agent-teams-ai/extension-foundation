import type { Json, ManifestSetting } from "@extension-foundation/core"
import type { SettingsRecord } from "../../domain/values.ts"

export interface Change {
  readonly setting: ManifestSetting
  readonly owner: string
  readonly value: Json
}
export interface NewSecret {
  readonly ref: string
  readonly value: string
  readonly sendTo: readonly string[]
}

export function applied(record: SettingsRecord, changes: readonly Change[], entered: ReadonlyMap<string, NewSecret>) {
  const values = new Map(Object.entries(record.values))
  const secrets = new Map(Object.entries(record.secrets))
  for (const { setting, value } of changes) {
    const { name, kind } = setting
    const secret = entered.get(name)
    if (kind === "value") {
      if (value === null) {
        values.delete(name)
      } else {
        values.set(name, value)
      }
    } else if (secret === undefined) {
      secrets.delete(name)
    } else {
      secrets.set(name, { ref: secret.ref, sendTo: [...secret.sendTo] })
    }
  }
  const { reuse: _reuse, ...written } = record
  return { ...written, values: Object.fromEntries(values), secrets: Object.fromEntries(secrets) }
}
