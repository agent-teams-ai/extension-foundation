/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { Type } from "typebox"
import { definePlugin, definePoint, tab } from "../../../src/features/contract/index.ts"
import { inputFor, manifestOf } from "./support.ts"

test("declared view components are immutable sorted metadata and do not start a loader", () => {
  let loaded = 0
  const load = async () => { loaded += 1; return { default: () => null } }
  const first = { kind: "z/tools/chart" }
  const components = [first, { kind: "acme/board" }]
  const place = definePoint("a/b/tabs", { kind: tab, input: Type.Object({}) })
  const item = place.add("board", { title: "Board", view: { load, components } })
  first.kind = "changed/name"
  components.length = 0
  const plugin = definePlugin({ id: "a/b", contributes: [item] })
  const manifest = manifestOf(inputFor(plugin, [place]))
  assert.deepEqual(manifest.contributes[0]?.views?.[0]?.components, ["acme/board", "z/tools/chart"])
  assert.ok(Object.isFrozen(item.views?.[0]?.components))
  assert.equal(loaded, 0)
})

test("ordinary views and an empty author component list add no manifest field", () => {
  const load = async () => ({ default: () => null })
  const place = definePoint("a/b/tabs", { kind: tab, input: Type.Object({}) })
  const plugin = definePlugin({ id: "a/b", contributes: [
    place.add("ordinary", { title: "Ordinary", view: load }),
    place.add("empty", { title: "Empty", view: { load, components: [] } }),
  ] })
  const views = manifestOf(inputFor(plugin, [place])).contributes.map((entry) => entry.views?.[0])
  for (const view of views) assert.ok(view !== undefined && !Object.hasOwn(view, "components"))
})
