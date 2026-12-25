import assert from "node:assert/strict"
import test from "node:test"
import { preparePluginInstance } from "../../../src/composition/plugin-instance.root.ts"
import { instanceOf } from "./support.ts"

test("the instance module composes over its four inputs and builds without acquisitions", async () => {
  assert.equal((await preparePluginInstance()).status, "prepared")
  const instance = await instanceOf({})
  assert.equal(typeof instance.invoke, "function")
})
