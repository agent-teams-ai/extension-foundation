import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { HostError } from "../../../src/features/commands/contracts/host-error.ts"
import type { NestedInspection } from "../../../src/features/commands/contracts/view.ts"
import { finishNestedInspection } from "../../../src/features/connections/composition/connections-of.ts"


test("carrier refuses a parent retired while its inspection response is held", { timeout: 10000 }, async () => {
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
  let parentLive = true
  const inspection: NestedInspection = { items: [], parentCurrent: () => parentLive }
  const work = Effect.promise(async () => { entered.resolve(); await release.promise; return inspection })
  const result = Effect.runPromise(finishNestedInspection(work, () => true))
  try { await entered.promise; parentLive = false } finally { release.resolve() }
  await assert.rejects(result, (error: unknown) => error instanceof HostError && error.code === "unavailable")
})
