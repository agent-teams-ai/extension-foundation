import { Effect } from "effect"
import { originsOf } from "../../domain/addresses.ts"
import { entryOf, ownerOf } from "../../domain/values.ts"
import type { PluginKey, Subject } from "../ports/neighbours.ts"
import { declaredSettings, inSecrets, loadRecords, valueOf } from "../records/records.ts"
import type { Sources } from "../records/records.ts"

// Lists of origins: equal only when the texts and the order are.
const sameList = (left: readonly string[], right: readonly string[]): boolean =>
  JSON.stringify(left) === JSON.stringify(right)

/** The secret, only while the addresses it may go to are those it was entered for. */
export const readSecret = (sources: Sources, key: PluginKey, subject: Subject, name: string) =>
  Effect.gen(function* () {
    const declared = yield* declaredSettings(sources, key)
    const setting = declared?.get(name)
    const owner = setting === undefined ? undefined : ownerOf(setting, subject)
    if (declared === undefined || setting?.kind !== "secret" || owner === undefined) {
      return
    }
    const records = yield* loadRecords(sources, key, subject, declared.values())
    const record = records.get(owner)
    const entry = record === undefined ? undefined : entryOf(record.secrets, name)
    const sendTo = originsOf(setting.sendTo, (other) => {
      const found = declared.get(other)
      const from = found === undefined ? undefined : ownerOf(found, subject)
      return found === undefined ? undefined : valueOf(found, from === undefined ? undefined : records.get(from))
    })
    if (entry === undefined || sendTo === undefined || !sameList(entry.sendTo, sendTo)) {
      return
    }
    const value = yield* inSecrets(sources, "get", () => sources.secrets.get(entry.ref))
    return value === undefined ? undefined : Object.freeze({ value, sendTo: Object.freeze(sendTo) })
  })
