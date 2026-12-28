/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { readManifest } from "../../../src/features/manifest/index.ts"

const read = (components: unknown) => readManifest(new TextEncoder().encode(JSON.stringify({
  format: 1, id: "a/b", version: "1.0.0", title: "B", builtWith: "0.2.0",
  contributes: [{ id: "a/b/tab", action: "add", target: "other/plugin/tabs", fields: { title: "Board" }, uses: [],
    views: [{ web: "view.js", styles: "shared", html: false, components }] }],
  opens: { places: [], items: [], operations: [], events: [] }, needs: [], requires: [], state: [], settings: [], environment: [],
  files: [{ path: "view.js", digest: `sha256:${"0".repeat(64)}`, size: 0, purpose: "view" }],
})))

test("special components use qualified names; declarations are data, never supplied schemas", () => {
  assert.equal(read(["acme/board", "z/tools/chart"]).ok, true)
  for (const invalid of [["z/tools/chart", "acme/board"], ["field"], ["acme/board", "acme/board"], ["acme/Board"], ["a/b/c/d"],
    ["../board"], [], [{ kind: "acme/board", props: {} }], "acme/board"]) {
    const result = read(invalid)
    assert.equal(result.ok, false, JSON.stringify(invalid))
    if (!result.ok) assert.equal(result.problems[0]?.code, "bad-shape")
  }
})
