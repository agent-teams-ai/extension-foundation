import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import type { Decision } from "../../../src/features/access/index.ts"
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
  await withAccess(fakes, (access) => Effect.sync(() => assert.equal(access.authority?.({ area: "area", plugin: "a/plugin", root: "root", contribution: "a/plugin/reviewer", installationId: "install", subject: { kind: "person", id: "alice" } }), undefined)))
  let revision = 0
  const owner = { ...fakes, rights: { ...fakes.rights, revision: () => revision } }
  await withAccess(owner, (access) => Effect.sync(() => {
    const guard = access.authority?.({ area: "area", plugin: "a/plugin", root: "root", contribution: "a/plugin/reviewer", installationId: "install", subject: { kind: "person", id: "alice" } })
    assert.ok(guard)
    assert.equal(guard(), true)
    // The synthetic owner changes policy and its revision in one synchronous transaction.
    revision += 1
    assert.equal(guard(), false)
    assert.equal(guard(), false)
    assert.ok(access.authority?.({ area: "area", plugin: "a/plugin", root: "root", contribution: "a/plugin/reviewer", installationId: "install", subject: { kind: "person", id: "alice" } })?.())
  }))
})

test("collection proof rejects forged or mismatched root, contribution, installation and subject", async () => {
  const { withAccess, request, person, contribution } = await import("./support.ts")
  const fakes = neighbours()
  const owner = { ...fakes, rights: { ...fakes.rights, revision: () => 0 } }
  await withAccess(owner, (access) => Effect.gen(function* () {
    const proof = access.authority?.({ area: "team", plugin: "acme/notes", root: "a1", contribution, installationId: "test-installation:acme/notes", subject: person })
    assert.ok(proof)
    const denied = (value: Decision) => {
      assert.equal(value.allowed, false)
      if (!value.allowed) assert.equal(value.reason, "authority")
    }
    denied(yield* access.decide(request("app/read"), () => true))
    denied(yield* access.decide(request("app/read", { root: "other" }), proof))
    denied(yield* access.decide(request("app/read", { caller: "acme/notes/other" }), proof))
    denied(yield* access.decide(request("app/read", { installationId: "other" }), proof))
    denied(yield* access.decide(request("app/read", { subject: { kind: "person", id: "other" } }), proof))
  }))
})
