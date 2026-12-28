import assert from "node:assert/strict"
import test from "node:test"
import { ann, data, open } from "./host-support.ts"

test("accepted install returns pending through authority outage and retains its writer through bounded close", { timeout: 15_000 }, async (t) => {
  const given = data(), entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
  const authority = Promise.withResolvers<void>()
  let exclusions = 0, unavailable = false
  const storage = { ...given.storage, installationSlots: { ...given.storage.installationSlots,
    release: async (owner: string) => { exclusions += 1; await given.storage.installationSlots.release(owner) },
    observe: async (...args: Parameters<typeof given.storage.installationSlots.observe>) => {
      if (unavailable) await authority.promise
      return given.storage.installationSlots.observe(...args)
    },
  } }
  const host = await open({ ...given, storage, files: { ...given.files, put: async (...args) => {
    unavailable = true; entered.resolve(); await release.promise; await given.files.put(...args)
  } } })
  t.after(async () => { authority.resolve(); release.resolve(); await host.close() })
  const area = await host.area("notes"), preview = await area.preview("mem:acme/a", ann)
  const installing = area.install(preview.preview, ann)
  await entered.promise
  const first = await host.close()
  assert.equal(first.settled, false)
  assert.equal(first.complete, false)
  assert.ok(first.debts.length > 0)
  assert.equal(exclusions, 0)
  const response = await installing
  assert.equal(response.operation, preview.operation)
  assert.equal(response.status, "pending")
  assert.equal(exclusions, 0)
  unavailable = false; authority.resolve(); release.resolve()
  let report = await host.close()
  for (let turn = 0; !report.settled && turn < 100; turn += 1) {
    await new Promise<void>(resolve => setImmediate(resolve))
    report = await host.close()
  }
  assert.equal(report.settled, true)
  assert.equal(exclusions, 1)
})
