import assert from "node:assert/strict"
import test from "node:test"
import { hostCloser } from "../../src/composition/close-host.ts"

test("connection cleanup refusal still closes commands and retains runtime custody for observation", async () => {
  let stopped = false
  let commands = 0
  let disposals = 0
  let settled = false
  const failure = Promise.withResolvers<void>()
  const close = hostCloser({ stopAdmission: () => { stopped = true },
    connections: () => settled ? Promise.resolve() : failure.promise,
    commands: async () => { commands += 1; return { complete: settled, settled, debts: [] } },
    dispose: async () => { disposals += 1 },
  })
  const first = close()
  assert.equal(stopped, true)
  assert.equal(close(), first)
  failure.reject(new Error("private provider text"))
  const pending = await first
  assert.equal(commands, 1)
  assert.deepEqual(pending, { complete: false, settled: false, debts: [{ kind: "connections-cleanup-pending" }] })
  assert.equal(disposals, 0)
  settled = true
  assert.equal((await close()).settled, true)
  await close()
  assert.equal(commands, 2)
  assert.equal(disposals, 1)
})

test("a command close failure cannot dispose borrowed providers", async () => {
  let disposed = false
  const close = hostCloser({ stopAdmission: () => {}, connections: async () => {},
    commands: async () => { throw new Error("private") }, dispose: async () => { disposed = true },
  })
  assert.deepEqual(await close(), { complete: false, settled: false, debts: [{ kind: "commands-cleanup-failed" }] })
  assert.equal(disposed, false)
})
