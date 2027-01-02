import { Effect } from "effect"
import { originsOf } from "../../domain/addresses.ts"
import { entryOf, ownerOf } from "../../domain/values.ts"
import type { PluginKey, Subject } from "../ports/neighbours.ts"
import { declaredSettings, inSecrets, loadRecords, valueOf } from "../records/records.ts"
import type { Sources } from "../records/records.ts"

const sameList = (left: readonly string[], right: readonly string[]): boolean =>
  JSON.stringify(left) === JSON.stringify(right)

const binding = (sources: Sources, key: PluginKey, subject: Subject, name: string) =>
  Effect.gen(function* () {
    const declared = yield* declaredSettings(sources, key)
    const setting = declared?.get(name)
    const owner = setting === undefined ? undefined : ownerOf(setting, subject)
    if (declared === undefined || setting?.kind !== "secret" || owner === undefined) {return}
    const records = yield* loadRecords(sources, key, subject, declared.values())
    const record = records.get(owner)
    const entry = record === undefined || record.closed === true ? undefined : entryOf(record.secrets, name)
    const sendTo = originsOf(setting.sendTo, (other) => {
      const found = declared.get(other)
      const from = found === undefined ? undefined : ownerOf(found, subject)
      return found === undefined ? undefined : valueOf(found, from === undefined ? undefined : records.get(from))
    })
    if (entry !== undefined && sendTo !== undefined && sameList(entry.sendTo, sendTo)) {
      return { ref: entry.ref, sendTo }
    }
    return
  })

/** Recheck the effective destination and binding after the asynchronous vault read as well. */
export const readSecret = (sources: Sources, key: PluginKey, subject: Subject, name: string) =>
  Effect.gen(function* () {
    const first = yield* binding(sources, key, subject, name)
    if (first === undefined) {return}
    const value = yield* inSecrets(sources, "get", () => sources.secrets.get(first.ref))
    if (value === undefined) {return}
    const current = yield* binding(sources, key, subject, name)
    if (current?.ref !== first.ref || !sameList(current.sendTo, first.sendTo)) {return}
    return Object.freeze({ value, sendTo: Object.freeze(current.sendTo) })
  })
