import assert from "node:assert/strict"
import test from "node:test"
import type { JsonSchema } from "@extension-foundation/core"
import { canonicalJson } from "@extension-foundation/core"
import { draftMatches } from "../../../src/features/commands/domain/draft-fields.ts"
const input = {
  policy: [{ plugin: "hana/desk", state: "hana/desk/draft", field: "/text" }], person: "ann", area: "work",
  viewer: { plugin: "hana/desk", installationId: "installed", contribution: "hana/desk/panel", digest: "exact-view-artifact" },
  target: { plugin: "hana/desk", installationId: "installed", data: "data-set", state: "hana/desk/draft", object: { type: "app/project", id: ["one"] } },
  schema: { type: "object", properties: { text: { type: "string" } } },
}
const matches = (value: Parameters<typeof draftMatches>[1] = input) => draftMatches(canonicalJson, value)
test("ordinary own-field identity survives execution replacement only within the same actual matching facts", () => {
  const before = matches()
  assert.equal(before.length, 1)
  assert.deepEqual(matches({ ...input }), before)
  const changed = [
    { ...input, viewer: { ...input.viewer, installationId: "new-install" }, target: { ...input.target, installationId: "new-install" } },
    { ...input, person: "bob" }, { ...input, area: "other" },
    { ...input, viewer: { ...input.viewer, digest: "changed-view" } },
    { ...input, target: { ...input.target, data: "migrated" } },
    { ...input, target: { ...input.target, object: { type: "app/project", id: ["two"] } } },
    { ...input, schema: { type: "object", properties: { text: { type: "string", maxLength: 20 } } } },
  ]
  for (const next of changed) assert.notDeepEqual(matches(next), before)
})
test("foreign, missing, secret, settings-like or incompatible fields offer no draft hint", () => {
  assert.deepEqual(matches({ ...input, policy: [] }), [])
  assert.deepEqual(matches({ ...input, target: { ...input.target, installationId: "reinstalled" } }), [])
  assert.deepEqual(matches({ ...input, target: { ...input.target, plugin: "foreign/state" } }), [])
  assert.deepEqual(matches({ ...input, policy: [{ ...input.policy[0]!, state: "hana/desk/settings" }] }), [])
  const incompatible: readonly JsonSchema[] = [{ type: "string", writeOnly: true }, { type: "string", format: "password" }, { type: "number" }]
  for (const text of incompatible) {
    assert.deepEqual(draftMatches(canonicalJson, { ...input, schema: { type: "object", properties: { text } } }), [])
  }
})
