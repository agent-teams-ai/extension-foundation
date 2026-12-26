/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { readManifest } from "../../../src/features/manifest/index.ts"

const action = { id: "a/b/open", action: "add", target: "a/b/menu", fields: { title: "Open", run: "a/b/do" }, uses: [{ id: "a/b/do" }] }
const document = (entry: object) => ({
  format: 1, id: "a/b", version: "1.0.0", title: "B", builtWith: "0.2.0", contributes: [entry], needs: [],
  opens: { places: [{ id: "a/b/menu", exportName: "menu", kind: "menu-action", input: {} }], items: [], operations: [], events: [] },
  requires: [], state: [], settings: [], environment: [], files: [],
})
const read = (entry: object) => readManifest(new TextEncoder().encode(JSON.stringify(document(entry))))

test("handwritten action manifest has exactly its operation and no view", () => {
  assert.equal(read(action).ok, true)
  for (const entry of [{ ...action, views: [] }, { ...action, uses: [] }, { ...action, uses: [{ id: "a/b/other" }] }, { ...action, fields: { title: "Open" } }]) {
    const result = read(entry)
    assert.equal(result.ok, false)
    if (!result.ok) assert.equal(result.problems[0]?.code, "bad-shape")
  }
})

test("an external add must declare a presentation without guessing its target kind", () => {
  const external = { ...action, target: "external/owner/place", fields: { title: "Open" }, uses: [] }
  const result = read(external)
  assert.equal(result.ok, false)
  if (!result.ok) assert.equal(result.problems[0]?.code, "bad-shape")
  // A separate manifest alone cannot know whether this external target is an action point.
  assert.equal(read({ ...action, target: "external/owner/place" }).ok, true)
})

test("a public state default is checked before it can enter a readable contract", () => {
  const value = { ...document(action), state: [{ id: "a/b/state", value: { type: "string" }, initial: 1, keep: "always", for: "person", allow: [] }] }
  const result = readManifest(new TextEncoder().encode(JSON.stringify(value)))
  assert.equal(result.ok, false)
  if (!result.ok) assert.deepEqual(result.problems.map(({ code, at }) => ({ code, at })), [{ code: "bad-shape", at: "/state/0/initial" }])
})
