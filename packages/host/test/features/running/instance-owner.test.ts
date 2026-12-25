import assert from "node:assert/strict"
import test from "node:test"
import { Context, Effect } from "effect"
import { openInstanceOwner } from "../../../src/features/running/adapters/instance-owner.ts"
import { StartFailed } from "../../../src/features/plugin-instance/index.ts"
import type { PluginInstance } from "../../../src/features/plugin-instance/index.ts"
import { failures } from "../../../src/features/running/composition/failures.ts"
import { barrier, failed } from "./support.ts"

const instance: PluginInstance = { invoke: async () => null }
const context = Context.empty()
const tally = () => ({ acquired: 0, released: 0 })
const resource = (seen: ReturnType<typeof tally>) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      seen.acquired += 1
    }),
    () =>
      Effect.sync(() => {
        seen.released += 1
      }),
  )

test("close before prepare builds nothing and a late prepare answers stopped", async () => {
  const seen = tally()
  const owner = openInstanceOwner(resource(seen).pipe(Effect.as(instance)), context, failures)
  assert.deepEqual(await owner.close(), { complete: true, settled: true, debts: [] })
  await assert.rejects(owner.prepare(), failed("stopped"))
  assert.deepEqual(seen, tally())
})

test("close while a resource is being acquired releases it exactly once", async () => {
  const seen = tally()
  const gate = barrier()
  const slow = Effect.acquireRelease(
    gate.block.pipe(
      Effect.andThen(
        Effect.sync(() => {
          seen.acquired += 1
        }),
      ),
    ),
    () =>
      Effect.sync(() => {
        seen.released += 1
      }),
  )
  const owner = openInstanceOwner(slow.pipe(Effect.andThen(Effect.never)), context, failures)
  const prepared = assert.rejects(owner.prepare(), failed("stopped"))
  await Effect.runPromise(gate.entered)
  const closed = owner.close()
  gate.release()
  await closed
  await prepared
  assert.deepEqual(seen, { acquired: 1, released: 1 })
})

test("two concurrent closes clean up once and answer with the same report", async () => {
  const seen = tally()
  const owner = openInstanceOwner(resource(seen).pipe(Effect.as(instance)), context, failures)
  await owner.prepare()
  const [first, second] = await Promise.all([owner.close(), owner.close()])
  assert.equal(first, second)
  assert.equal(seen.released, 1)
})

test("every cleanup error becomes a debt", async () => {
  const broken = (message: string) => Effect.addFinalizer(() => Effect.die(new Error(message)))
  const owner = openInstanceOwner(
    broken("first").pipe(Effect.andThen(broken("second")), Effect.as(instance)),
    context,
    failures,
  )
  await owner.prepare()
  const report = await owner.close()
  assert.equal(report.complete, false)
  assert.equal(report.settled, true)
  const messages = report.debts.map((debt) => String(Reflect.get(Object(debt), "cause")))
  assert.deepEqual(messages.sort(), ["Error: first", "Error: second"])
})

test("a build error after an acquisition releases it and keeps the cause", async () => {
  const seen = tally()
  const cause = new Error("no database")
  const failure = new StartFailed({ reason: "failed", cause })
  const owner = openInstanceOwner(resource(seen).pipe(Effect.andThen(Effect.fail(failure))), context, failures)
  await assert.rejects(owner.prepare(), (error) => error === failure)
  await owner.close()
  assert.deepEqual(seen, { acquired: 1, released: 1 })
})

test("a second prepare is a programmer error", async () => {
  const owner = openInstanceOwner(Effect.succeed(instance), context, failures)
  await owner.prepare()
  await assert.rejects(owner.prepare(), TypeError)
  await owner.close()
})

test("close does not finish while the build is still acquiring", async () => {
  const gate = barrier()
  const slow = Effect.acquireRelease(gate.block, () => Effect.void).pipe(Effect.andThen(Effect.never))
  const owner = openInstanceOwner(slow, context, failures)
  const prepared = assert.rejects(owner.prepare(), failed("stopped"))
  await Effect.runPromise(gate.entered)
  let closed = false
  const closing = owner.close().then(() => {
    closed = true
  })
  await new Promise(setImmediate)
  assert.equal(closed, false)
  gate.release()
  await closing
  await prepared
})
