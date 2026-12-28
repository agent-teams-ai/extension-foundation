import { isDescribed } from "@extension-foundation/core"
import type { Json, ManifestState, Step } from "@extension-foundation/core"
import { Effect } from "effect"
import { Value } from "typebox/value"
import { jsonCopy, withinLimit } from "../../domain/json.ts"
import { MigrationFailed } from "./migration-failed.ts"
import type { Files, StateRecord } from "../ports/changes.ts"

type NamedStep = NonNullable<ManifestState["steps"]>[number]
export interface Run { readonly state: ManifestState; readonly steps: readonly NamedStep[]; readonly digest: string; readonly direction: "up" | "down" }
const isStep = (value: unknown): value is Step<Json, Json> => isDescribed(value) && value.kind === "step"
  && "up" in value && typeof value.up === "function" && "down" in value
  && (typeof value.down === "function" || value.down === "not-possible")
const load = (files: Files, run: Run, step: NamedStep) => Effect.tryPromise({
  try: async () => {
    const module = await files.load(run.digest, step.file)
    const value: unknown = typeof module === "object" && module !== null && "default" in module ? module.default : undefined
    if (!isStep(value) || (value.down === "not-possible") !== (step.oneWay === true)) {throw new TypeError("not a step")}
    return value
  }, catch: () => new MigrationFailed({ state: run.state.id, step: step.name, reason: "file" }),
}).pipe(Effect.timeoutOrElse({ duration: "10 seconds", orElse: () => Effect.fail(new MigrationFailed({ state: run.state.id, step: step.name, reason: "timeout" })) }))

const identity = (run: Run, step: NamedStep) => JSON.stringify([run.digest, step.file])

/** Load each step once before scheduling records; only copied values cross its function boundary. */
export function stepRunner(files: Files) {
  const cache = new Map<string, Step<Json, Json>>()
  const prepare = (run: Run): Effect.Effect<void, MigrationFailed> => Effect.gen(function* () {
    for (const named of run.steps) {
      const key = identity(run, named)
      const value = cache.get(key) ?? (yield* load(files, run, named))
      if ((value.down === "not-possible") !== (named.oneWay === true)) {
        return yield* Effect.fail(new MigrationFailed({ state: run.state.id, step: named.name, reason: "file" }))
      }
      cache.set(key, value)
    }
  })
  const execute = (run: Run, row: StateRecord): Effect.Effect<Json, MigrationFailed> => Effect.gen(function* () {
    let value = row.value
    for (const named of run.steps) {
      const selected = cache.get(identity(run, named))
      const transform = run.direction === "up" ? selected?.up : selected?.down
      if (transform === undefined) {return yield* Effect.fail(new MigrationFailed({ state: run.state.id, step: named.name, reason: "file" }))}
      if (transform === "not-possible") {return yield* Effect.fail(new MigrationFailed({ state: run.state.id, step: named.name, reason: "one-way" }))}
      const copied = yield* Effect.try({ try: () => ({ input: jsonCopy(value),
        key: run.state.key === undefined ? undefined : jsonCopy(JSON.parse(row.item)) }),
        catch: () => new MigrationFailed({ state: run.state.id, step: named.name, reason: "bad-value" }),
      })
      const { input, key } = copied
      const result = yield* Effect.tryPromise({ try: async () => transform(input, Object.freeze(key === undefined ? {} : { key })),
        catch: () => new MigrationFailed({ state: run.state.id, step: named.name, reason: "error" }),
      }).pipe(Effect.timeoutOrElse({ duration: "10 seconds", orElse: () => Effect.fail(new MigrationFailed({ state: run.state.id, step: named.name, reason: "timeout" })) }))
      value = yield* Effect.try({ try: () => jsonCopy(result),
        catch: () => new MigrationFailed({ state: run.state.id, step: named.name, reason: "bad-value" }),
      })
    }
    return value
  })
  return { prepare, execute }
}
export const validate = (state: ManifestState, value: Json, step?: string): Effect.Effect<Json, MigrationFailed> => Effect.try({
  try: () => {
    const copy = jsonCopy(value)
    if (!withinLimit(copy) || !Value.Check(state.value, copy)) {throw new TypeError("invalid result")}
    return copy
  }, catch: () => new MigrationFailed({ state: state.id, ...(step === undefined ? {} : { step }), reason: "bad-value" }),
})
