import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { info, origin, owner, prepareFeature, Roots } from "./support.ts"

const build = async <E>(application: Parameters<typeof prepareFeature<E>>[0]) => {
  const prepared = await prepareFeature(application)
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") throw new Error("not prepared")
  return Effect.runPromiseExit(
    Effect.map(Roots, ({ feature }) => feature.capabilities).pipe(Effect.provide(prepared.prepared.layer(Roots))))
}

test("the capabilities module combines the application and the network", async () => {
  const built = await build(Effect.succeed(owner("application", [info("a/x.read")])))
  assert.equal(built._tag, "Success")
  if (built._tag !== "Success") return
  assert.deepEqual(built.value.list().map(({ id }) => id), ["a/x.read", "host/http.request"])
  assert.deepEqual(await built.value.run("a/x.read", {}, origin), ["application", "a/x.read"])
})

test("a wrong list or a failing application fails the construction", async () => {
  assert.equal((await build(Effect.succeed(owner("application", [info("host/x.read")]))))._tag, "Failure")
  assert.equal((await build(Effect.fail(new Error("no capabilities"))))._tag, "Failure")
})
