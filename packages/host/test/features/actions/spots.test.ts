import assert from "node:assert/strict"
import test from "node:test"
import { planActions } from "../../../src/features/actions/domain/participants.ts"
import { contribution, manifest } from "./manifests.ts"

const spot = "acme/reports/title"
const add = (plugin: string, name: string, at: string) =>
  manifest(plugin, { contributes: [contribution(`${plugin}/${name}`, "add", spot, { fields: { at } })] })
const choices = { picked: {}, order: {} }

test("two instead of a spot keep their default until a person chooses one", () => {
  const plugins = [add("acme/one", "left", "before"), add("acme/two", "first", "instead"), add("acme/three", "second", "instead")]
  const plan = planActions(plugins, choices)
  assert.deepEqual(plan.places.get(spot)?.map((entry) => entry.contribution), ["acme/one/left"])
  assert.deepEqual(plan.conflicts, [{
    target: spot,
    contributions: ["acme/three/second", "acme/two/first"],
  }])
  const chosen = planActions(plugins, { picked: { [spot]: "acme/three/second" }, order: {} })
  assert.deepEqual(chosen.places.get(spot)?.map((entry) => entry.contribution), ["acme/one/left", "acme/three/second"])
  assert.deepEqual(chosen.conflicts, [])
})

test("one instead without a choice does not act and is no conflict; chosen, it replaces the default", () => {
  const one = [add("acme/one", "mark", "after"), add("acme/two", "replacement", "instead")]
  const plan = planActions(one, choices)
  assert.deepEqual(plan.places.get(spot)?.map((entry) => entry.contribution), ["acme/one/mark"])
  assert.deepEqual(plan.conflicts, [])
  const chosen = planActions(one, { picked: { [spot]: "acme/two/replacement" }, order: {} })
  assert.deepEqual(chosen.places.get(spot)?.map((entry) => entry.contribution), ["acme/one/mark", "acme/two/replacement"])
})

test("before, after and around stay beside a chosen replacement in the order of the place", () => {
  const plugins = [
    add("acme/one", "before", "before"), add("acme/two", "after", "after"), add("acme/three", "around", "around"),
    ...["a", "b"].map((name, index) => add(`acme/${name}`, "instead", "instead")),
  ]
  const plan = planActions(plugins, { picked: { [spot]: "acme/a/instead" }, order: {} })
  assert.deepEqual(plan.places.get(spot)?.map((entry) => [entry.contribution, entry.fields.at]),
    [["acme/a/instead", "instead"], ["acme/one/before", "before"], ["acme/three/around", "around"], ["acme/two/after", "after"]])
})
