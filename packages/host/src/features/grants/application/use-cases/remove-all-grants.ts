import { Effect } from "effect"
import type { PluginKey } from "../ports/grant.ts"
import { call, grantKey, write } from "../records/records.ts"
import type { Env } from "../records/records.ts"

const ATTEMPTS = 16

/** Removes everything, also a corrupt record: the caller asks for exactly that. */
export const removeAllGrants = (env: Env, plugin: PluginKey) => {
  const key = grantKey(plugin)
  return Effect.gen(function* () {
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const record = yield* call(env, () => env.storage.read("grants", key))
      const removed = record !== undefined && (yield* write(env, key, () => env.storage.remove("grants", key, record.revision), (result) => result))
      if (record === undefined || removed) {
        if (env.session.delete(key)) {
          env.changes += 1
          env.writing.invalidated(key)
        }
        return
      }
    }
    return yield* env.failures.storage(new Error(`grants record ${key} keeps changing`))
  })
}
