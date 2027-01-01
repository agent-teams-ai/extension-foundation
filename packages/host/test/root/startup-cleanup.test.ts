import assert from "node:assert/strict"
import test from "node:test"
import { openHost, oneOwner, type HostOptions } from "../../src/index.ts"
import { ann, data } from "./host-support.ts"

test("failed Host construction retains its writer until the existing scope settles", { timeout: 5_000 }, async () => {
  const given = data()
  const claimed = Promise.withResolvers<void>(), releasing = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
  const slots = given.storage.installationSlots
  const storage = { ...given.storage, installationSlots: { ...slots,
    claim: async () => { const owner = await slots.claim(); claimed.resolve(); return owner },
    release: async (owner: string) => { releasing.resolve(); await release.promise; await slots.release(owner) },
  } }
  const event = { kind: "event", id: "test/invalid", data: { type: "string", pattern: "[" } } as unknown as NonNullable<HostOptions["events"]>[number]
  let startup: Promise<unknown> | undefined
  try {
    startup = openHost({ storage, files: given.files, capabilities: { list: () => [], run: async () => null },
      rights: oneOwner(ann.id), history: given.history, secrets: given.secrets, events: [event] })
    let settled = false
    void startup.then(() => { settled = true }, () => { settled = true })
    await claimed.promise
    await releasing.promise
    await assert.rejects(given.reopenStorage().installationSlots.claim(), /already open/)
    assert.equal(settled, false)
    release.resolve()
    const error: unknown = await startup.then(() => { throw new Error("startup unexpectedly succeeded") }, reason => reason)
    assert.ok(error instanceof Error)
    assert.match(error.message, /regular expression|unterminated/i)
    const next = given.reopenStorage(), owner = await next.installationSlots.claim()
    await next.installationSlots.release(owner)
  } finally {
    release.resolve()
    await startup?.catch(() => {})
  }
})

test("failed Host construction preserves a failed writer release as unresolved", { timeout: 5_000 }, async () => {
  const given = data(), slots = given.storage.installationSlots
  const storage = { ...given.storage, installationSlots: { ...slots,
    release: async () => { throw new Error("release-failed") },
  } }
  const event = { kind: "event", id: "test/invalid", data: { type: "string", pattern: "[" } } as unknown as NonNullable<HostOptions["events"]>[number]
  const failure: unknown = await openHost({ storage, files: given.files, capabilities: { list: () => [], run: async () => null },
    rights: oneOwner(ann.id), history: given.history, secrets: given.secrets, events: [event] }).then(
    () => { throw new Error("startup unexpectedly succeeded") }, error => error,
  )
  assert.ok(failure instanceof AggregateError, `cleanup failure must be distinguishable: ${String(failure)}`)
  assert.match(String(failure.cause), /regular expression|unterminated/i)
  assert.ok(failure.errors.some((error: unknown) => error instanceof Error && error.message === "release-failed"))
  await assert.rejects(given.reopenStorage().installationSlots.claim(), /already open/)
})
