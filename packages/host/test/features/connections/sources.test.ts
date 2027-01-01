import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Exit } from "effect"
import type { AuthorizedItem } from "../../../src/features/commands/contracts/view.ts"
import { sourceReferences } from "../../../src/features/connections/composition/sources.ts"
import { HostError } from "../../../src/features/commands/contracts/host-error.ts"

const item = (generationId: string, contribution = "a/plugin/page"): AuthorizedItem => ({
  source: { revocation: 0, installationId: "installed", generationId, executionId: `execution:${generationId}`, contribution, plugin: "a/plugin", area: "work" },
  id: contribution, contribution, plugin: "a/plugin", version: "1.0.0", digest: "sha256:bytes",
  pluginTitle: "Plugin", fields: { title: "Page" }, uses: ["a/plugin/run"], views: [],
})

test("source references stay stable across unchanged observations and stopped watches, but never cross connections", async () => {
  const first = sourceReferences()
  const second = sourceReferences()
  assert.equal(Exit.isSuccess(await Effect.runPromiseExit(first.resolve("local-data-only:1"))), false)
  const shown = first.project("page", [item("generation")])[0]
  assert.ok(shown)
  const again = first.project("page", [item("generation")])[0]
  assert.equal(again?.from.reference, shown.from.reference)
  assert.equal("source" in shown, false)
  assert.equal(JSON.stringify(shown).includes("installed"), false)
  assert.equal(JSON.stringify(shown).includes("generation"), false)
  assert.equal(Exit.isSuccess(await Effect.runPromiseExit(first.resolve(shown.from.reference))), true)
  assert.equal(Exit.isSuccess(await Effect.runPromiseExit(second.resolve(shown.from.reference))), false)
  first.clear()
  assert.equal(Exit.isSuccess(await Effect.runPromiseExit(first.resolve(shown.from.reference))), false)
})

test("replacement removes only the affected reference and reinstalling identical descriptions cannot revive it", async () => {
  const sources = sourceReferences()
  const shown = sources.project("page", [item("old"), item("same", "other/page")])
  const old = shown[0]
  const sibling = shown[1]
  assert.ok(old)
  assert.ok(sibling)
  const changed = sources.project("page", [item("new"), item("same", "other/page")])
  assert.notEqual(changed[0]?.from.reference, old.from.reference)
  assert.equal(changed[1]?.from.reference, sibling.from.reference)
  assert.equal(Exit.isSuccess(await Effect.runPromiseExit(sources.resolve(old.from.reference))), false)
  sources.project("page", [])
  const reinstalled = sources.project("page", [item("old")])[0]
  assert.notEqual(reinstalled?.from.reference, old.from.reference)
})

test("a new execution of the same selected generation changes only its own attachment reference", () => {
  const sources = sourceReferences()
  const first = item("same-selected")
  const sibling = item("unaffected", "other/page")
  const before = sources.project("page", [first, sibling])
  const restarted = { ...first, source: { ...first.source, executionId: "restarted-execution" } }
  const after = sources.project("page", [restarted, sibling])
  assert.notEqual(after[0]?.from.reference, before[0]?.from.reference)
  assert.equal(after[1]?.from.reference, before[1]?.from.reference)
})

test("unique empty places are bounded before allocation without invalidating issued references", async () => {
  const sources = sourceReferences()
  const shown = sources.project("active", [item("current")])[0]
  assert.ok(shown)
  for (let index = 1; index < 1000; index += 1) assert.deepEqual(sources.project(`empty-${index}`, []), [])
  for (let index = 1000; index < 1100; index += 1) {
    assert.throws(() => sources.project(`empty-${index}`, []), (error: unknown) => error instanceof HostError && error.code === "limited" && error.retry === "later")
  }
  assert.equal(sources.project("active", [item("current")])[0]?.from.reference, shown.from.reference)
  assert.equal(Exit.isSuccess(await Effect.runPromiseExit(sources.resolve(shown.from.reference))), true)
  assert.deepEqual(sources.project("empty-1", []), [])
})


test("a new revocation stamp retires the old token while preserving a sibling", async () => {
  const sources = sourceReferences()
  const first = item("generation-a", "a/plugin/first")
  const siblingBase = item("generation-b", "b/plugin/page")
  const sibling = { ...siblingBase, plugin: "b/plugin", source: { ...siblingBase.source, plugin: "b/plugin" } }
  const [old, kept] = sources.project("place", [first, sibling])
  assert.ok(old !== undefined && kept !== undefined)
  const renewed = { ...first, source: { ...first.source, revocation: 1 } }
  const [fresh, same] = sources.project("place", [renewed, sibling])
  assert.notEqual(fresh?.from.reference, old.from.reference)
  assert.equal(same?.from.reference, kept.from.reference)
  await assert.rejects(Effect.runPromise(sources.resolve(old.from.reference)))
})
