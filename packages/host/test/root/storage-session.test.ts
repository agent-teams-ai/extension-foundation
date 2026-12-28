import assert from "node:assert/strict"
import test from "node:test"
import { data, open } from "./host-support.ts"

test("one storage adapter cannot create two live Host owners", async () => {
  const given = data()
  const first = await open(given)
  try {
    let refusedByOwner = false
    const slots = given.storage.installationSlots
    const storage = { ...given.storage, installationSlots: {
      ...slots,
      claim: async () => {
        try { return await slots.claim() } catch (error) {
          refusedByOwner = error instanceof Error && error.message === "installation writer already open"
          throw error
        }
      },
    } }
    await assert.rejects(open({ ...given, storage }))
    assert.equal(refusedByOwner, true)
    const session = await given.storage.installationSlots.session()
    assert.equal(session.exclusive, true)
    assert.equal((await given.storage.installationSlots.session()).owner, session.owner)
  } finally {
    await first.close()
  }
})
