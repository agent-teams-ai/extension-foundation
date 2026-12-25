import assert from "node:assert/strict"
import test from "node:test"
import { Duration, Effect } from "effect"
import { active, adds, noChoices, places, plugin, requires, withGraph } from "./support.ts"

// The targets are 300 ms to build and 100 ms per answer; the thresholds leave three times that for shared runners.
const buildLimit = 900
const answerLimit = 300

const id = (index: number) => `acme/p${String(index).padStart(4, "0")}`
const many = Array.from({ length: 1000 }, (_, index) =>
  index === 0 || index >= 200
    ? plugin(id(index), { opens: places(`${id(index)}/tabs`) })
    : plugin(id(index), {
        opens: places(`${id(index)}/tabs`),
        requires: [requires(id(index - 1))],
        contributes: [adds(`${id(index)}/one`, `${id(index - 1)}/tabs`)],
      }),
)

const timed = <A>(name: string, limit: number, effect: Effect.Effect<A>) =>
  Effect.map(Effect.timed(effect), ([duration, value]) => {
    const took = Duration.toMillis(duration)
    console.log(`${name}: ${took.toFixed(1)} ms`)
    assert.ok(took <= limit, `${name} took ${took} ms`)
    return value
  })

test("a thousand plugins stay within the time limits", async () => {
  await withGraph((graph) =>
    Effect.gen(function* () {
      const relations = yield* timed("build", buildLimit, graph.build(many.map(active), noChoices))
      const answer = <A>(name: string, query: () => A) => timed(name, answerLimit, Effect.sync(query))
      yield* answer("explain", () => relations.explain(`plugin:${id(100)}`))
      const impact = yield* answer("impact", () => relations.impact(id(0)))
      assert.equal(impact.items.length, 199)
      const path = yield* answer("path", () => relations.path(`plugin:${id(199)}`, `plugin:${id(0)}`))
      assert.equal(path.items.length, 199)
      yield* answer("cycles", () => relations.cycles())
      yield* answer("reach", () => relations.reach(id(199)))
    }),
  )
})
