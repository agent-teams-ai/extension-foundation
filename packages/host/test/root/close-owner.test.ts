import assert from "node:assert/strict"
import test from "node:test"
import { Context, Effect } from "effect"
import { hostCloser } from "../../src/composition/close-host.ts"
import { createInstanceOwner } from "../../src/features/running/testing/instance-owner.ts"
import { closeCommandsIn } from "../../src/features/commands/composition/close-commands.ts"

for (const failure of [() => "private callback", new Error("private cleanup text", { cause: () => "private cause" })]) {
  test(`actual non-cloneable cleanup failure preserves terminal private/public status (${typeof failure})`, async () => {
    const instance = createInstanceOwner(Effect.gen(function* () {
      yield* Effect.addFinalizer(() => Effect.die(failure))
      return { invoke: async () => null }
    }), Context.empty())
    await instance.prepare()
    const terminal = await instance.close()
    assert.equal(terminal.complete, false)
    assert.equal(terminal.settled, true)
    const owner = closeCommandsIn(() => Effect.succeed(terminal))
    let disposals = 0
    const close = hostCloser({ stopAdmission: () => {}, connections: async () => {},
      commands: () => Effect.runPromise(owner.close), dispose: async () => { disposals += 1 },
    })
    const publicReport = await close()
    const privateReport = await Effect.runPromise(owner.finalize)
    assert.deepEqual(publicReport, { complete: false, settled: true, debts: [{ kind: "cleanup-failed" }] })
    assert.deepEqual(privateReport, publicReport)
    assert.deepEqual(await close(), publicReport)
    assert.equal(disposals, 1)
    assert.equal(JSON.stringify(publicReport).includes("private"), false)
  })
}
