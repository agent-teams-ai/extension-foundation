import assert from "node:assert/strict"
import test from "node:test"
import { readManifest } from "@extension-foundation/core"
import { chooseView } from "../../../src/dom/choose-view.ts"

// These have the same web descriptor shape as an installed Host manifest. The
// reader establishes the prerequisites before the browser chooses a view.
const source = {
  format: 1, id: "a/p", version: "1.0.0", title: "P", builtWith: "0.2.0", needs: [],
  opens: { places: [], items: [], operations: [], events: [] }, requires: [], state: [], settings: [], environment: [],
  contributes: [{ id: "a/p/tab", action: "add", target: "app/x/y", fields: {}, uses: [], views: [
    { web: "views/frame.js", styles: "frame", html: false },
    { web: "views/special.js", styles: "shared", html: false, components: ["acme/board"] },
    { web: "views/plain.js", styles: "own", html: false },
  ] }],
  files: ["frame", "special", "plain"].map((name) => ({
    path: `views/${name}.js`, digest: `sha256:${"0".repeat(64)}`, size: 1, purpose: "view",
  })),
}
const read = (value: unknown) => readManifest(new TextEncoder().encode(JSON.stringify(value)))
const manifest = read(source)
assert.ok(manifest.ok, JSON.stringify(manifest))
const views = manifest.manifest.contributes[0]?.views
assert.ok(views)

const all = { special: ["acme/board"], allowStyles: ["shared", "own"] as const, scope: true }

test("selects the first supported declared view without loading it", () => {
  assert.deepEqual(chooseView(views, all), { index: 1, view: views[1], styles: "shared" })
  assert.deepEqual(chooseView(views, { ...all, special: [] }), { index: 2, view: views[2], styles: "own" })
  assert.equal(chooseView(views.slice(0, 2), { ...all, special: [] }), undefined)
  const reordered = [views[2], views[1]].filter((view) => view !== undefined)
  assert.deepEqual(chooseView(reordered, { ...all, allowStyles: ["shared"] }),
    { index: 1, view: views[1], styles: "shared" })
})

test("shared falls back to own only when own is allowed", () => {
  assert.deepEqual(chooseView(views, { ...all, scope: false }), { index: 1, view: views[1], styles: "own" })
  assert.deepEqual(chooseView(views, { ...all, allowStyles: ["own"] }), { index: 1, view: views[1], styles: "own" })
  assert.equal(chooseView(views, { ...all, allowStyles: ["shared"], scope: false }), undefined)
  assert.equal(chooseView(views, { ...all, allowStyles: [] }), undefined)
})

test("the manifest reader refuses an undeclared web file and invalid special names", () => {
  const contribution = source.contributes[0]
  assert.ok(contribution)
  for (const [view, code] of [
    [{ web: "views/missing.js", styles: "shared", html: false }, "unknown-file"],
    [{ web: "views/plain.js", styles: "shared", html: false, components: ["board"] }, "bad-shape"],
  ]) {
    const result = read({ ...source, contributes: [{ ...contribution, views: [view] }] })
    assert.ok(!result.ok)
    assert.ok(result.problems.some((problem) => problem.code === code))
  }
})
