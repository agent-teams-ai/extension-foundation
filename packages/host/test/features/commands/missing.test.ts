import assert from "node:assert/strict"
import test from "node:test"
import type { Manifest } from "@extension-foundation/core"
import { missingOf, withheldOf } from "../../../src/features/commands/application/records/missing.ts"

const manifest: Manifest = {
  format: 1,
  id: "bob/history",
  version: "1.0.0",
  title: "History",
  builtWith: "0.0.0",
  contributes: [
    { id: "bob/history/tab", action: "add", target: "acme/projects/tabs", fields: {}, uses: [{ id: "test/projects.readHistory" }] },
    { id: "bob/history/refresh", action: "add", target: "host/schedule", fields: {}, uses: [] },
    { id: "bob/history/optional", action: "add", target: "acme/projects/tabs", fields: {}, uses: [{ id: "test/projects.readHistory", optional: true }] },
  ],
  needs: [{ id: "test/projects.readHistory", contract: "sha256:old" }],
  opens: { places: [], items: [], operations: [], events: [] },
  requires: [],
  state: [],
  settings: [],
  environment: [],
  files: [],
}

test("missingOf reports an incompatible application capability contract", () => {
  assert.deepEqual(missingOf(manifest, new Map(), new Map([["test/projects.readHistory", "sha256:new"]])), [
    { kind: "capability", id: "test/projects.readHistory", reason: "incompatible", optional: false },
  ])
})

test("withheldOf turns off only the contribution whose required need changed", () => {
  const contracts = new Map([["test/projects.readHistory", "sha256:new"]])
  assert.deepEqual(withheldOf(manifest, manifest.contributes[0]!, contracts), [
    { kind: "capability", id: "test/projects.readHistory", reason: "incompatible", optional: false },
  ])
  assert.deepEqual(withheldOf(manifest, manifest.contributes[1]!, contracts), [])
  assert.deepEqual(withheldOf(manifest, manifest.contributes[2]!, contracts), [])
  assert.deepEqual(withheldOf(manifest, manifest.contributes[0]!, new Map([["test/projects.readHistory", "sha256:old"]])), [])
})
