import assert from "node:assert/strict"
import test from "node:test"
import { Context, Effect } from "effect"
import type { BoundInvocation } from "live-module-updates"
import { generationEntry } from "../../../src/features/running/adapters/invocation.ts"
import type { Args } from "../../../src/features/running/adapters/invocation.ts"
import type { RootLease } from "../../../src/features/running/contracts/running.ts"
import { failures } from "../../../src/features/running/composition/failures.ts"
import { barrier, cause } from "./support.ts"

test("the instance receives the retained child capability while the original caller lease is already closed", async () => {
  const identity = Object.freeze({})
  let children = 0
  const lease = (parent = false): RootLease => {
    let open = true
    return {
      identity,
      retain: () => { assert.ok(open, "cannot retain a released lease"); children += 1; return lease() },
      release: () => { assert.ok(open); open = false; if (!parent) children -= 1 },
    }
  }
  const original = lease(true)
  const blocked = barrier()
  const input = { value: "plain-data" }
  const invocation = { input }
  const controller = new AbortController()
  let admissions = 0
  const entry = generationEntry({ invoke: async (_name, actual, actualCause, signal) => {
    assert.notEqual(actual.lifetime, original)
    assert.equal(actual.lifetime.identity, identity)
    assert.equal(actualCause, cause)
    assert.equal("lifetime" in actualCause, false)
    assert.equal(signal, controller.signal)
    assert.deepEqual(actual.input, input)
    assert.equal("lifetime" in input, false)
    const nested = actual.lifetime.retain()
    assert.equal(nested.identity, identity)
    nested.release()
    await blocked.wait()
    return "settled"
  } }, { context: Context.empty(), failures, abandoned: new Set(), entered: proof => {
    assert.equal(proof, identity)
    admissions += 1
    return () => { admissions -= 1 }
  } })
  const continuation: BoundInvocation<Args, unknown> = { generationId: "generation:test", invoke: async () => { throw new Error("unexpected invocation") } }
  const work = Promise.resolve(entry.invoke(continuation, { kind: "call", contribution: "test", invocation,
    admission: { cause, lifetime: original, admitted: () => true }, signal: controller.signal }))
  original.release()
  assert.throws(() => original.retain())
  await Effect.runPromise(blocked.entered)
  assert.equal(children, 1)
  assert.equal(admissions, 1)
  assert.equal("lifetime" in invocation, false)
  blocked.release()
  assert.equal(await work, "settled")
  assert.equal(children, 0)
  assert.equal(admissions, 0)
})
