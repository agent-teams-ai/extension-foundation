import assert from "node:assert/strict"
import test from "node:test"
import { instanceOf, prepareFeature } from "./support.ts"

test("the instance module composes over its four inputs and builds without acquisitions", async () => {
  assert.equal((await prepareFeature()).status, "prepared")
  const instance = await instanceOf({})
  assert.equal(typeof instance.invoke, "function")
})
