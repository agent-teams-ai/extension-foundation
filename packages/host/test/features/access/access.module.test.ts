import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { neighbours, prepareFeature, Roots } from "./support.ts"

test("the module composes over its six neighbours", async () => {
  const result = await prepareFeature(neighbours())
  assert.equal(result.status, "prepared")
})

test("a failing provider leaves nothing built", async () => {
  const result = await prepareFeature(neighbours(), Effect.fail(new Error("no rights")))
  assert.equal(result.status, "prepared")
  if (result.status !== "prepared") {
    return
  }
  const outcome = await Effect.runPromiseExit(Effect.provide(Roots, result.prepared.layer(Roots)))
  assert.equal(outcome._tag, "Failure")
})

test("collection authority follows the product rights owner revision and fails closed without it", async () => {
  const { withAccess } = await import("./support.ts")
  const fakes = neighbours()
  await withAccess(fakes, (access) => Effect.sync(() => assert.equal(access.authority?.("area", "a/plugin"), undefined)))
  let revision = 0
  const owner = { ...fakes, rights: { ...fakes.rights, revision: () => revision } }
  await withAccess(owner, (access) => Effect.sync(() => {
    const guard = access.authority?.("area", "a/plugin")
    assert.ok(guard)
    assert.equal(guard(), true)
    // The synthetic owner changes policy and its revision in one synchronous transaction.
    revision += 1
    assert.equal(guard(), false)
    assert.equal(guard(), false)
    assert.ok(access.authority?.("area", "a/plugin")?.())
  }))
})
