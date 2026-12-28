import { Effect } from "effect"
import { keyParts, prefixRange, recordKey, stateRecordKey } from "../../domain/record-key.ts"
import { parseState } from "../../domain/records.ts"
import { jsonCopy } from "../../domain/json.ts"
import type { PluginKey } from "../ports/installation.ts"
import type { StateRecord } from "../ports/state-sets.ts"
import { corruptRecord, listRecords, readRecord, saveRecord } from "./access.ts"
import type { Records } from "./access.ts"

const unpart = (part: string): string | undefined => part === "-" ? "" : part.startsWith(".") ? part.slice(1) : undefined

export const readSet = (records: Records, request: { readonly key: PluginKey; readonly set: string; readonly state?: string }) =>
  Effect.gen(function* () {
    const { key, set, state } = request
    const prefix = state === undefined ? recordKey(key.area, key.plugin, set) : recordKey(key.area, key.plugin, set, state)
    const stored = yield* listRecords(records, "state", prefixRange(prefix))
    const result: StateRecord[] = []
    for (const row of stored) {
      const parts = yield* Effect.try({ try: () => keyParts(row.key), catch: records.failures.storage })
      const parsed = parseState(row.value)
      const [area, plugin, namedSet, namedState, encodedOwner, encodedItem] = parts
      const owner = encodedOwner === undefined ? undefined : unpart(encodedOwner)
      const item = encodedItem === undefined ? undefined : unpart(encodedItem)
      if (parts.length !== 6 || area !== key.area || plugin !== key.plugin || namedSet !== set ||
        namedState === undefined || owner === undefined || item === undefined || parsed === undefined) {
        return yield* corruptRecord(records, "state", row.key)
      }
      result.push({ state: namedState, owner, item, activity: parsed.activity, value: jsonCopy(parsed.value), ...(parsed.madeFrom === undefined ? {} : { madeFrom: parsed.madeFrom }) })
    }
    return result
  })

export const writeSetRecord = (records: Records, key: PluginKey, set: string, record: StateRecord) =>
  Effect.gen(function* () {
    const at = stateRecordKey(key, set, record.state, record)
    const { value, activity, madeFrom } = record
    const data = jsonCopy({ value, activity, ...(madeFrom === undefined ? {} : { madeFrom }) })
    if (parseState(data) === undefined) {return yield* corruptRecord(records, "state", at)}
    for (let attempt = 0; attempt < 16; attempt += 1) {
      const found = yield* readRecord(records, "state", at)
      const saved = yield* saveRecord(records, { kind: "state", key: at, value: data, expected: found?.revision ?? "absent" })
      if (saved.saved) {return}
    }
    return yield* records.failures.storage({ code: "state-conflict", key: at })
  })
