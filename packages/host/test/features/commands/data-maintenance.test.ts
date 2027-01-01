import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { StorageFailed } from "../../../src/features/installations/contracts/errors.ts"
import type { CleanupTarget, StateSets } from "../../../src/features/commands/application/ports/updates.ts"
import { maintainStateSets } from "../../../src/features/commands/application/use-cases/maintain-state-sets.ts"

const key = { area: "team", plugin: "a/plugin" }
test("exact rejected cleanup survives restart while current, archive and unmarked legacy Keep remain untouched", async () => {
  const physical = new Map([['current', ['user-value']], ['archive', ['retained-value']], ['legacy', ['kept-before-I7']], ['partial', ['incomplete-write']]])
  let target: CleanupTarget | undefined = { attemptId: "original", installationId: "old-life", data: "partial", digest: "digest" }
  let unavailable = true, scans = 0, removals = 0
  const reopen = (): StateSets => ({
    pendingCleanup: () => Effect.sync(() => { scans += 1; return target === undefined ? [] : [{ key, target: { ...target } }] }),
    stage: () => Effect.die("maintenance must never replay staging"),
    cleanupRejected: (_key, expected) => Effect.suspend(() => {
      assert.deepEqual(expected, target)
      if (unavailable) return Effect.fail(new StorageFailed({ cause: "cleanup unavailable" }))
      return Effect.sync(() => { removals += 1; physical.delete(expected.data); target = undefined })
    }),
  })
  const originalDebt = { plugin: key.plugin, installationId: "old-life", operation: "rejected-original", set: "partial", phase: "data", code: "recovery-required" } as const
  assert.equal((await Effect.runPromise(maintainStateSets(reopen(), key.area, [originalDebt])))[0]?.set, "partial")
  assert.equal(physical.has("partial"), true)
  unavailable = false
  assert.deepEqual(await Effect.runPromise(maintainStateSets(reopen(), key.area, [])), [])
  assert.equal(scans, 2)
  assert.equal(removals, 1)
  assert.equal(physical.has("partial"), false)
  assert.deepEqual(physical.get("current"), ["user-value"])
  assert.deepEqual(physical.get("archive"), ["retained-value"])
  assert.deepEqual(physical.get("legacy"), ["kept-before-I7"])
})
