import assert from "node:assert/strict"
import test from "node:test"
import { prepareGuarded, world } from "./support.ts"

test("guarded states compose over states, access and rights", async () => {
  assert.equal((await prepareGuarded(world())).status, "prepared")
})
