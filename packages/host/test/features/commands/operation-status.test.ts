import assert from "node:assert/strict"
import test from "node:test"
import { Data, Effect } from "effect"
import { TestClock } from "effect/testing"
import { receiptDecision } from "../../../src/features/commands/domain/operation.ts"
import { publishOperation } from "../../../src/features/commands/composition/publish-operation.ts"
import type { OperationFact } from "../../../src/features/commands/domain/operation.ts"
import { readOperation } from "../../../src/features/commands/application/use-cases/read-operation.ts"
import type { Guarding } from "../../../src/features/commands/application/records/guard.ts"

const by = { kind: "person", id: "alice" } as const
const binding = { operation: "operation", by, action: "update", acceptedAt: 0, expiresAt: 100 } as const
class Refused extends Data.TaggedError("Refused")<{ readonly code: string }> {}
const failures = {
  refused: (code: string) => new Refused({ code }),
  storage: () => new Refused({ code: "storage" }),
  revision: () => new Refused({ code: "revision" }),
  notFound: () => new Refused({ code: "not-found" }),
}
const guarding = (may: () => boolean): Guarding => ({
  failures,
  permissions: { rights: { may: async () => [may()] }, history: {
    decided: () => Effect.die("unused"), activities: () => Effect.die("unused"),
  } },
})
const request = { plugin: "x/plugin", operation: "operation", by }
const operationStatus = (fact: OperationFact | undefined, operation: string, now: number) => publishOperation({ operation, receipt: receiptDecision(fact, now) })

const execute = <A, E>(work: Effect.Effect<A, E>) =>
  Effect.runPromise(work.pipe(Effect.provide(TestClock.layer()), Effect.scoped))

test("canonical receipt knowledge never implies executable adoption or cleanup", () => {
  assert.deepEqual(operationStatus({ binding, status: "committed" }, "operation", 50), {
    operation: "operation", action: "update", status: "selected", adoption: "not-established", cleanup: "not-established",
  })
  assert.deepEqual(operationStatus(undefined, "operation", 50), {
    operation: "operation", status: "unavailable", reason: "not-established",
  })
  assert.deepEqual(operationStatus({ binding }, "operation", 200), {
    operation: "operation", action: "update", status: "pending", stage: "accepted",
  })
  assert.deepEqual(operationStatus({ binding, status: "committed" }, "operation", 100), {
    operation: "operation", status: "unavailable", reason: "not-retained",
  })
})

test("historical refusal stays refused and arbitrary stored reasons never escape", () => {
  assert.deepEqual(operationStatus({ binding, status: "rejected", reason: "revision-changed" }, "operation", 50), {
    operation: "operation", action: "update", status: "refused", code: "revision-changed",
  })
  assert.deepEqual(operationStatus({ binding, status: "rejected", reason: "private/source/path" }, "operation", 50), {
    operation: "operation", action: "update", status: "refused", code: "change-refused",
  })
})

test("status requires current management and the exact original requester, even after reconnect", async () => {
  const operations = { execution: () => undefined, outcome: () => Effect.succeed<OperationFact>({ binding, status: "committed" }) }
  const deps = { ...guarding(() => true), operations }
  const result = await execute(readOperation(deps, "team", request))
  assert.equal(publishOperation(result).status, "selected")
  const stranger = await execute(Effect.flip(readOperation(deps, "team", {
    ...request, by: { kind: "person", id: "bob" },
  })))
  assert.ok(stranger instanceof Refused)
  assert.equal(stranger.code, "not-allowed")
  let reads = 0
  await execute(Effect.exit(readOperation({ ...guarding(() => false), operations: { execution: () => undefined,
    outcome: () => Effect.sync(() => { reads += 1; return undefined }),
  } }, "team", request)))
  assert.equal(reads, 0)
})

test("revocation during the authority read prevents status disclosure", async () => {
  let may = true
  const result = await execute(Effect.flip(readOperation({ ...guarding(() => may), operations: { execution: () => undefined,
    outcome: () => Effect.sync(() => { may = false; return { binding, status: "committed" } as const }),
  } }, "team", request)))
  assert.ok(result instanceof Refused)
  assert.equal(result.code, "not-allowed")
})
