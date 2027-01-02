import assert from "node:assert/strict"
import test from "node:test"
import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import { CallFailed } from "../../../src/features/plugin-instance/index.ts"
import type { RootLease } from "../../../src/features/plugin-instance/index.ts"
import { contribution, rawInstanceOf, testLifetime, why } from "./support.ts"
import type { Ctx } from "./support.ts"

const id = "acme/projects/c"

test("a nested call borrows the actual invoker's proof without exposing it to plugin input or context", async () => {
  const root = testLifetime()
  const proofs: RootLease[] = []
  let late: (() => Promise<Json>) | undefined
  const instance = await rawInstanceOf({
    contributes: [contribution({ uses: [{ id: "bob/history/list" }] })],
    ports: { call: (_caller, _target, input, scope) => Effect.sync(() => {
      assert.deepEqual(input, { of: 1 })
      assert.deepEqual(scope.cause, { ...why, depth: why.depth + 1 })
      assert.equal(scope.lifetime.identity, root.identity)
      assert.notEqual(scope.lifetime, root)
      const nested = scope.lifetime.retain()
      nested.release()
      proofs.push(scope.lifetime)
      return [1]
    }) },
    run: async (input: Json, ctx: Ctx) => {
      assert.deepEqual(input, { ordinary: true })
      assert.equal("lifetime" in ctx, false)
      assert.equal("identity" in ctx, false)
      late = () => ctx.call({ op: "bob/history/list" }, { of: 1 })
      return await late()
    },
  })
  try {
    assert.deepEqual(await instance.invoke(id, { input: { ordinary: true }, lifetime: root }, why, new AbortController().signal), [1])
    assert.equal(proofs.length, 1)
    assert.throws(() => proofs[0]!.retain(), { code: "root-lifetime.closed" })
    assert.ok(late)
    await assert.rejects(late, (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "unavailable")
    assert.equal(proofs.length, 1, "closed plugin context cannot reenter the Host with an old proof")
  } finally { root.release() }
})

test("a stale or aborted invocation is refused before file, settings or plugin work", async () => {
  let work = 0
  const instance = await rawInstanceOf({ load: async () => { work += 1; return { run: () => null } } })
  const closed = testLifetime()
  closed.release()
  const expectUnavailable = (error: unknown) => error instanceof CallFailed && error.code === "unavailable"
  await assert.rejects(instance.invoke(id, { lifetime: closed }, why, new AbortController().signal), expectUnavailable)
  const live = testLifetime()
  const controller = new AbortController()
  controller.abort()
  try { await assert.rejects(instance.invoke(id, { lifetime: live }, why, controller.signal), expectUnavailable) }
  finally { live.release() }
  assert.equal(work, 0)
  if (false) {
    // @ts-expect-error Actual instance admission cannot omit its Host-issued lifetime proof.
    await instance.invoke(id, {}, why, new AbortController().signal)
  }
})
