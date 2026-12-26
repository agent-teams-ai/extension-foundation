import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { prepareDiagnostics, Roots } from "./support.ts"

test("the last 1,000 entries of each area are kept, oldest first", async () => {
  const result = await prepareDiagnostics()
  assert.equal(result.status, "prepared")
  if (result.status !== "prepared") {
    return
  }
  const lists = await Effect.runPromise(
    Effect.provide(
      Effect.flatMap(Roots, ({ app }) =>
        Effect.gen(function* () {
          for (let n = 0; n < 1_005; n += 1) {
            yield* app.diagnostics.record("team", { code: "observer-failed", activity: `${n}` })
          }
          yield* app.diagnostics.record("other", { code: "check-failed", activity: "x" })
          return [yield* app.diagnostics.list("team"), yield* app.diagnostics.list("other")] as const
        }),
      ),
      result.prepared.layer(Roots),
    ),
  )
  assert.equal(lists[0].length, 1_000)
  assert.equal(lists[0][0]?.activity, "5")
  assert.equal(lists[1].length, 1)
})
