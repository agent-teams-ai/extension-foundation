import assert from "node:assert/strict"
import test from "node:test"
import type { JsonSchema, Manifest, ManifestContribution, ManifestOperation } from "@extension-foundation/core"
import { affected } from "../../../src/features/version-changes/domain/affected.ts"
import { manifest, state } from "./support.ts"

const object = (properties: Record<string, JsonSchema> = {}, required: string[] = []) => ({ type: "object", properties, required })
const op = (id: string, over: Partial<ManifestOperation> = {}): ManifestOperation => ({ id: `acme/board/${id}`, exportName: id, input: object(), output: object(), uses: [], allow: ["handle", "wrap", "observe"], ...over })
const contribution = (id: string, target: string, uses: readonly string[] = [], action: ManifestContribution["action"] = "handle"): ManifestContribution => ({ id: `gil/cards/${id}`, target, action, fields: {}, uses: uses.map((id) => ({ id })) })
const withOps = (...operations: ManifestOperation[]): Manifest => ({ ...manifest(), opens: { ...manifest().opens, operations } })
const others = (...contributes: ManifestContribution[]): Manifest[] => [{ ...manifest(), id: "gil/cards", contributes }]

test("remove and directional operation changes name each exact contribution edge", () => {
  const before = withOps(op("gone"), op("input"), op("output"), op("allow"))
  const after = withOps(op("input", { input: object({ title: { type: "string" } }, ["title"]) }),
    op("output", { output: { type: "number" } }), op("allow", { allow: [] }))
  const uses = others(contribution("call", "host/commands", ["acme/board/gone", "acme/board/input", "acme/board/output"]), contribution("handle", "acme/board/allow"))
  assert.deepEqual(affected(before, after, uses), [
    { plugin: "gil/cards", contribution: "gil/cards/call", target: "acme/board/gone", reason: "removed" },
    { plugin: "gil/cards", contribution: "gil/cards/call", target: "acme/board/input", reason: "changed" },
    { plugin: "gil/cards", contribution: "gil/cards/call", target: "acme/board/output", reason: "changed" },
    { plugin: "gil/cards", contribution: "gil/cards/handle", target: "acme/board/allow", reason: "changed" },
  ])
})

test("callers accept wider inputs but participants must support every direction", () => {
  const old = op("save", { input: { type: "integer" }, output: { type: "number" } })
  const next = op("save", { input: { type: "number" }, output: { type: "integer" } })
  assert.deepEqual(affected(withOps(old), withOps(next), others(contribution("call", "host/commands", [old.id]))), [])
  assert.deepEqual(affected(withOps(old), withOps(next), others(contribution("wrapper", old.id, [old.id], "wrap"))).map((row) => row.contribution), ["gil/cards/wrapper"])
})

test("aliases resolve only own namespace; places/events/state use reader compatibility", () => {
  const place = { id: "acme/board/list", exportName: "list", kind: "tab", input: object({ title: { type: "string" } }) }
  const event = { id: "acme/board/event", exportName: "event", data: { type: "integer" } }
  const stored = state({ allow: ["read"], exportName: "rows" })
  const before = { ...manifest(stored), opens: { ...manifest().opens, places: [place], events: [event] } }
  const after = { ...manifest({ ...stored, allow: [] }), opens: { ...manifest().opens,
    places: [{ ...place, id: "acme/board/renamed", renamedFrom: [place.id] }], events: [{ ...event, data: { type: "number" } }] } }
  assert.deepEqual(affected(before, after, others(contribution("read", "host/commands", [place.id, event.id, stored.id]))), [
    { plugin: "gil/cards", contribution: "gil/cards/read", target: event.id, reason: "changed" },
    { plugin: "gil/cards", contribution: "gil/cards/read", target: stored.id, reason: "changed" },
  ])
})
