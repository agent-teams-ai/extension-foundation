import assert from "node:assert/strict"
import test from "node:test"
import { oneOwner } from "../../src/index.ts"
import { ann, code, data, open } from "./host-support.ts"

test("management revoked while history is read prevents the completed page from being disclosed", async (t) => {
  const given = data()
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  let authorized = true, scans = 0
  const host = await open({ ...given,
    rights: { ...oneOwner(ann.id), may: async (_by, _area, requests) => requests.map(() => authorized) },
    history: { ...given.history, scan: async (...args) => {
      scans += 1
      entered.resolve()
      await release.promise
      return given.history.scan(...args)
    } },
  })
  t.after(async () => { release.resolve(); await host.close() })
  const area = await host.area("notes")
  const pending = area.history({}, 10, ann)
  await entered.promise
  authorized = false
  release.resolve()
  assert.equal(await code(pending), "not-allowed")
  assert.equal(scans, 1)
  authorized = true
  assert.deepEqual(await area.history({}, 10, ann), { activities: [], partial: false })
})
