import assert from "node:assert/strict"
import test from "node:test"
import { Clock, Deferred, Effect, Fiber } from "effect"
import { installationOf } from "../../../src/features/installations/testing/installation.ts"
import { PackageRefused } from "../../../src/features/packages/contracts/errors.ts"
import { withNewer } from "./support.ts"

test("native module isolates failures and selects only aged stable metadata", async () => {
  const installed = [
    installationOf({ key: { area: "a", plugin: "good" }, version: "1.0.0", source: "custom:ok" }),
    installationOf({ key: { area: "a", plugin: "bad" }, source: "custom:broken" }),
  ]
  const answer = await withNewer({
    open: () => Effect.die("metadata must not open an archive"),
    versions: (source) => source === "custom:broken" ? Effect.fail(new PackageRefused({ code: "offline" })) : Effect.map(Clock.currentTimeMillis, (now) => [
      { version: "1.2.0", reference: "custom:new", at: now - 3600000 },
      { version: "2.0.0-beta.1", reference: "custom:beta", at: now - 172800000 },
      { version: "1.1.0", reference: "custom:stable", at: now - 86400000 },
    ]),
  }, (newer) => newer.find(installed), () => installed)
  assert.deepEqual(answer.failed, ["bad"])
  assert.equal(answer.items[0]?.version, "1.1.0")
  assert.equal(answer.items[0]?.source, "custom:stable")
})

test("removal or changed source while metadata arrives discards the hint", async () => {
  for (const removed of [true, false]) {
    const original = installationOf({ version: "1.0.0", source: "custom:old" })
    let current = [original]
    const answer = await withNewer({
      open: () => Effect.die("unexpected archive read"),
      versions: () => Effect.sync(() => {
        current = removed ? [] : [{ ...original, source: "custom:other" }]
        return [{ version: "1.1.0", reference: "custom:old@1.1.0", at: -86400000 }]
      }),
    }, (newer) => newer.find([original]), () => current)
    assert.deepEqual(answer, { items: [], failed: [] })
  }
})

test("final snapshot drops A replaced while a deferred sibling B is pending", async () => {
  const a = installationOf({ key: { area: "a", plugin: "A" }, version: "1.0.0", source: "custom:A" })
  const b = installationOf({ key: { area: "a", plugin: "B" }, version: "1.0.0", source: "custom:B" })
  let current = [a, b]
  const answer = await Effect.runPromise(Effect.gen(function*() {
    const ready = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    return yield* Effect.promise(() => withNewer({
      open: () => Effect.die("no archives"),
      versions: (source) => Effect.gen(function*() {
        if (source === "custom:B") yield* Deferred.await(release)
        else yield* Deferred.succeed(ready, undefined)
        return [{ version: "1.1.0", reference: `${source}@1.1.0`, at: -86400000 }]
      }),
    }, (newer) => Effect.gen(function*() {
      const fiber = yield* Effect.forkChild(newer.find([a, b]))
      yield* Deferred.await(ready)
      yield* Effect.yieldNow
      current = [b]
      yield* Deferred.succeed(release, undefined)
      return yield* Fiber.join(fiber)
    }), () => current))
  }))
  assert.deepEqual(answer.items.map((hint) => hint.plugin), ["B"])
  assert.deepEqual(answer.failed, [])
})
