import assert from "node:assert/strict"
import test from "node:test"
import { declareModule, defineContract, type CapabilitiesOf } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, implement } from "@get-modular/effect"
import { Effect } from "effect"
import { checkBindings, type Binding } from "./wiring.ts"

const Value = defineContract<number>()({ id: "test/value", revision: 1 })
interface Ports extends CapabilitiesOf<typeof Value> {}
const owner = { authority: "test", path: ["bindings"] }
const valueDeclaration = declareModule({
  moduleId: "test/value", implementationId: "test/value/default", owner,
  provides: [Value.provide()], slots: [],
})
const rootDeclaration = declareModule({
  moduleId: "test/root", implementationId: "test/root/default", owner,
  provides: [], slots: [Value.slot("first", required()), Value.slot("second", required())],
})
const declarations = [valueDeclaration, rootDeclaration]
const roots = ["test/root/default"]
const binding = (slot: string, provider = "test/value/default"): Binding =>
  ({ module: "test/root/default", slot, provider })

async function composition() {
  let calls = 0
  const value = implement<Ports>()(valueDeclaration, () => Effect.sync(() => {
    calls += 1
    return { instance: 1, capabilities: { "test/value": 1 } }
  }))
  const root = implement<Ports>()(rootDeclaration, () => Effect.sync(() => {
    calls += 1
    return { instance: undefined, capabilities: {} }
  }))
  const prepared = await effectFor<Ports>().prepare({
    profileId: "test/bindings", modules: [value, root], roots: { root },
  })
  if (prepared.status !== "prepared") assert.fail("the TEST inventory does not compose")
  assert.equal(calls, 0)
  return prepared.composition
}

const mismatch = (rule: string) => (error: unknown): boolean => {
  assert.ok(typeof error === "object" && error !== null && "code" in error && "details" in error)
  assert.equal(error.code, "conformance.wiring.mismatch")
  const details = error.details
  assert.ok(typeof details === "object" && details !== null && "differences" in details)
  const differences = details.differences
  assert.ok(Array.isArray(differences))
  assert.ok(differences.some((difference: unknown) =>
    typeof difference === "object" && difference !== null && "rule" in difference && difference.rule === rule))
  return true
}

test("equal provider pins and every promised binding agree in either order", async () => {
  const actual = await composition()
  const bindings = [binding("first"), binding("second")]
  for (const rows of [bindings, bindings.toReversed()]) {
    checkBindings(actual, declarations, { bindings: rows, roots, unused: { "test/value": "test/value/default" } })
  }
  // ADR-0037 allows an unlisted completed required row with one pinned provider.
  checkBindings(actual, declarations, { bindings: [binding("first")], roots })
})

test("a correct later binding cannot erase a wrong provider pin", async () => {
  const actual = await composition()
  const bindings = [binding("first", "test/value/wrong"), binding("second")]
  for (const rows of [bindings, bindings.toReversed()]) {
    assert.throws(() => checkBindings(actual, declarations, { bindings: rows, roots }),
      mismatch("oracle-provider-conflict"))
  }
})

test("conflicting promises for the same slot refuse in either order", async () => {
  const actual = await composition()
  const bindings = [binding("first", "test/value/wrong"), binding("first"), binding("second")]
  for (const rows of [bindings, bindings.toReversed()]) {
    assert.throws(() => checkBindings(actual, declarations, { bindings: rows, roots }),
      mismatch("oracle-row-conflict"))
  }
})

test("a binding cannot overwrite a conflicting unused capability pin", async () => {
  const actual = await composition()
  assert.throws(() => checkBindings(actual, declarations, {
    bindings: [binding("first"), binding("second")], roots,
    unused: { "test/value": "test/value/wrong" },
  }), mismatch("oracle-provider-conflict"))
})

test("every promised row is checked even when another row uses the same capability", async () => {
  const actual = await composition()
  const missing = {
    ...actual,
    plan: { ...actual.plan, bindings: actual.plan.bindings.filter((row) => row.slotId !== "first") },
  }
  assert.throws(() => checkBindings(missing, declarations, {
    bindings: [binding("first"), binding("second")], roots,
  }), mismatch("row"))
})
