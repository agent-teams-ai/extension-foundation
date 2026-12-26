import { Effect } from "effect"
import { frozen, ownerOf } from "../../domain/values.ts"
import type { PluginKey, Subject } from "../ports/neighbours.ts"
import { declaredSettings, loadRecords, valueOf } from "../records/records.ts"
import type { Sources } from "../records/records.ts"

/** Every declared setting; a secret answers only with its name. */
export const readSettings = (sources: Sources, key: PluginKey, subject: Subject) =>
  Effect.gen(function* () {
    const declared = yield* declaredSettings(sources, key)
    if (declared === undefined) {
      return yield* Effect.fail(sources.failures.value(key.plugin, ["not installed"]))
    }
    const records = yield* loadRecords(sources, key, subject, declared.values())
    return frozen(Object.fromEntries([...declared].map(([name, setting]) => {
      const owner = ownerOf(setting, subject)
      const record = owner === undefined ? undefined : records.get(owner)
      return [name, setting.kind === "secret" ? { secret: true, name } : valueOf(setting, record) ?? null]
    })))
  })
