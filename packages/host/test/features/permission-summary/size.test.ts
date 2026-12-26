import assert from "node:assert/strict"
import test from "node:test"
import { Duration, Effect } from "effect"
import { active, capability, contribution, manifest, noChoices, operation, withSummary } from "./support.ts"

const id = (index: number) => `acme/p${String(index).padStart(4, "0")}`
// The first 200 call each other in a chain: the sets have to travel the whole way.
const many = Array.from({ length: 1000 }, (_, index) =>
  manifest(id(index), {
    operations: [operation(`${id(index)}/op`)],
    contributes: [
      contribution(`${id(index)}/main`, "handle", `${id(index)}/op`, index < 199
        ? ["app/contacts.read", `${id(index + 1)}/op`]
        : ["app/contacts.read", "app/mail.send"]),
    ],
  }),
)

test("a thousand plugins are summarized within one second", async () => {
  await withSummary([capability("app/contacts.read"), capability("app/mail.send", { effect: "send" })], (summary) =>
    Effect.gen(function* () {
      const [duration, result] = yield* Effect.timed(Effect.sync(() => summary.of(many.map(active), noChoices)))
      console.log(`of: ${Duration.toMillis(duration).toFixed(1)} ms`)
      assert.ok(Duration.toMillis(duration) < 1000)
      assert.equal(result.size, 1000)
      assert.ok(result.get(id(0))?.some((item) => item.kind === "flow"))
    }),
  )
})
