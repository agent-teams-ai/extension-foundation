interface Field { readonly plugin: string; readonly state: string; readonly field: string }
const object = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === "object" && value !== null && !Array.isArray(value)
/** Trusted server input is still closed and copied before any connection acquisition can await. */
export const snapshotDraftFields = (input: unknown): readonly Field[] => {
  if (!Array.isArray(input) || input.length > 200) {throw new TypeError("invalid ordinary draft field policy")}
  const fields: Field[] = []
  for (const row of input) {
    if (!object(row) || Object.keys(row).toSorted().join(",") !== "field,plugin,state" || typeof row.plugin !== "string" || typeof row.state !== "string" || typeof row.field !== "string"
      || row.plugin.length > 200 || !row.state.startsWith(`${row.plugin}/`) || row.state.length > 512 || row.field.length > 2048) {throw new TypeError("invalid ordinary draft field policy")}
    fields.push(Object.freeze({ plugin: row.plugin, state: row.state, field: row.field }))
  }
  if (new Set(fields.map(({ plugin, state, field }) => JSON.stringify([plugin, state, field]))).size !== fields.length) {throw new TypeError("duplicate ordinary draft field policy")}
  return Object.freeze(fields)
}
