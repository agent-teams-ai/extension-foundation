import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { linksOf } from "../../../src/features/relation-graph/domain/links.ts"
import { chainChoices, history, projects, rules } from "./chain.ts"
import { build } from "./support.ts"

const expected: unknown = JSON.parse(readFileSync(new URL("chain.expected.json", import.meta.url), "utf8"))

test("the chain answers explain, impact, path, reach and cycles", async () => {
  const relations = await build([projects, history, rules], chainChoices)
  assert.deepEqual(
    {
      explainOperation: relations.explain("operation:acme/projects/create-task"),
      explainHistory: relations.explain("plugin:bob/history"),
      impactProjects: relations.impact("acme/projects"),
      pathToProjects: relations.path("plugin:carol/rules", "plugin:acme/projects"),
      pathToIssues: relations.path("plugin:carol/rules", "capability:acme/issues.create"),
      reachProjects: relations.reach("acme/projects"),
      reachHistory: relations.reach("bob/history"),
      reachRules: relations.reach("carol/rules"),
      cycles: relations.cycles(),
    },
    expected,
  )
})

test("without history its places are missing and impact names one cause", async () => {
  const { nodes } = linksOf([projects, rules], {})
  assert.deepEqual(
    nodes.filter((node) => node.missing).map((node) => node.id),
    ["item:bob/history/tab", "place:bob/history/entry-panels", "plugin:bob/history"],
  )
  const relations = await build([projects, rules])
  assert.deepEqual(relations.impact("bob/history"), {
    complete: true,
    items: [{ plugin: "carol/rules", because: "bob/history" }],
  })
})

test("an unknown id gives empty answers", async () => {
  const relations = await build([projects])
  const none = { complete: true, items: [] }
  assert.deepEqual(relations.explain("plugin:no/such"), none)
  assert.deepEqual(relations.impact("no/such"), none)
  assert.deepEqual(relations.reach("no/such"), none)
  assert.deepEqual(relations.path("plugin:no/such", "plugin:acme/projects"), none)
  assert.deepEqual(relations.path("plugin:acme/projects", "plugin:no/such"), none)
})
