import type { Json } from "@extension-foundation/core"

type Fields = { readonly [name: string]: Json }

const isFields = (value: Json): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value)
const isList = (value: Json): value is readonly Json[] => Array.isArray(value)
const isSetting = (value: Fields): value is Fields & { readonly setting: string } =>
  Object.keys(value).length === 1 && Object.hasOwn(value, "setting") && typeof value.setting === "string"

/**
 * The limit with the settings put in, as the decision reads it; nothing when a setting is not there or is not a text.
 * A grant must never be stored with less of a limit than this.
 */
export function withSettings(only: Json, settings: Fields): Json | undefined {
  if (isList(only)) {
    const list = only.map((entry) => withSettings(entry, settings))
    return list.every((entry) => entry !== undefined) ? list : undefined
  }
  if (!isFields(only)) {
    return only
  }
  if (isSetting(only)) {
    const value = new Map(Object.entries(settings)).get(only.setting)
    return typeof value === "string" ? value : undefined
  }
  const entries: [string, Json][] = []
  for (const [name, entry] of Object.entries(only)) {
    const resolved = withSettings(entry, settings)
    if (resolved === undefined) {
      return undefined
    }
    entries.push([name, resolved])
  }
  return Object.fromEntries(entries)
}
