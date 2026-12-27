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

test("presentation selection preserves action, page and schedule refusals", () => {
  const inspect = (value: object) => readManifest(new TextEncoder().encode(JSON.stringify(value)))
  const file = { path: "entry.js", digest: `sha256:${"0".repeat(64)}`, size: 0, purpose: "view" }
  for (const entry of [
    { ...action, fields: { run: 1 } },
    { ...action, uses: [{ id: "a/b/do" }, { id: "a/b/other" }] },
    { ...action, file: "entry.js" },
    { ...action, views: [{ web: "entry.js", styles: "shared", html: false }] },
  ]) {
    const result = inspect({ ...document(entry), files: [file] })
    assert.equal(result.ok, false)
    if (!result.ok) assert.equal(result.problems[0]?.code, "bad-shape")
  }
  const known = (kind: string, entry: object) => ({
    ...document(entry), files: [file],
    opens: { places: [{ id: "a/b/menu", exportName: "menu", kind, input: {} }], items: [], operations: [], events: [] },
  })
  const mismatch = inspect(known("panel", action))
  assert.equal(mismatch.ok, false)
  if (!mismatch.ok) assert.equal(mismatch.problems[0]?.at, "/contributes/0")
  const view = { ...action, uses: [], fields: { title: "Page", path: "home" }, views: [{ web: "entry.js", styles: "shared", html: false }] }
  assert.equal(inspect(known("page", view)).ok, true)
  const badPath = inspect(known("page", { ...view, fields: { path: "../home" } }))
  assert.equal(badPath.ok, false)
  if (!badPath.ok) assert.equal(badPath.problems[0]?.at, "/contributes/0/fields/path")
  const schedule = { ...action, target: "host/schedule", fields: { every: "1h" }, uses: [], file: "entry.js" }
  assert.equal(inspect({ ...document(schedule), files: [{ ...file, purpose: "logic" }] }).ok, true)
})
