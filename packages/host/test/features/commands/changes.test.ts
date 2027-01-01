import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Exit, Scope } from "effect"
import { changesOf } from "../../../src/features/commands/application/records/changes.ts"

test("each subscription owns its lifetime even when callbacks are identical", async () => {
  const changes = changesOf("test")
  const first = Scope.makeUnsafe()
  const second = Scope.makeUnsafe()
  let calls = 0
  const listener = () => { calls += 1 }
  try {
    await Effect.runPromise(Scope.provide(changes.watch("area", listener), first))
    await Effect.runPromise(Scope.provide(changes.watch("area", listener), second))
    await Effect.runPromise(changes.emit("area"))
    assert.equal(calls, 2)
    await Effect.runPromise(Scope.close(first, Exit.void))
    await Effect.runPromise(changes.emit("area"))
    assert.equal(calls, 3)
    await Effect.runPromise(Scope.close(second, Exit.void))
    await Effect.runPromise(changes.emit("area"))
    assert.equal(calls, 3)
  } finally {
    await Effect.runPromise(Scope.close(first, Exit.void))
    await Effect.runPromise(Scope.close(second, Exit.void))
  }
})

test("closing one subscription during delivery preserves its sibling", async () => {
  const changes = changesOf("test")
  const first = Scope.makeUnsafe()
  const second = Scope.makeUnsafe()
  let calls = 0
  const listener = () => {
    calls += 1
    if (calls === 1) Effect.runSync(Scope.close(first, Exit.void))
  }
  try {
    await Effect.runPromise(Scope.provide(changes.watch("area", listener), first))
    await Effect.runPromise(Scope.provide(changes.watch("area", listener), second))
    await Effect.runPromise(changes.emit("area"))
    assert.equal(calls, 2)
    await Effect.runPromise(changes.emit("area"))
    assert.equal(calls, 3)
  } finally {
    await Effect.runPromise(Scope.close(first, Exit.void))
    await Effect.runPromise(Scope.close(second, Exit.void))
  }
})
