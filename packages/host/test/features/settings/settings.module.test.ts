import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { prepareFeature, run, key, ann, world } from "./support.ts"

test("the settings module composes over its three neighbours and acquires nothing", async () => {
  assert.equal((await prepareFeature(world([]))).status, "prepared")
  assert.deepEqual(await run(world([]), (settings) => settings.read(key, ann)), {})
})

test("a plugin that is not installed has no settings", async () => {
  const given = { ...world([]), installed: false }
  const failure = await run(given, (settings) => Effect.flip(settings.read(key, ann)))
  assert.equal(failure._tag, "InvalidValue")
  assert.equal(await run(given, (settings) => settings.secret(key, ann, "token")), undefined)
})
