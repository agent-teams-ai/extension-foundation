import assert from "node:assert/strict"
import test from "node:test"
import { openHost, oneOwner } from "../../src/index.ts"
import { createMemoryHistory, createMemorySecrets, createMemoryStorage } from "../../src/testing.ts"

test("the public Host attaches an authenticated page and closes it before its commands", async () => {
  const host = await openHost({
    storage: createMemoryStorage(), files: { put: async () => {}, read: async () => { throw Object.assign(new Error("resource unavailable"), { code: "resource-unavailable" }) }, load: async () => ({}), remove: async () => {} },
    capabilities: { list: () => [], run: async () => null }, rights: oneOwner("local"),
    history: createMemoryHistory(), secrets: createMemorySecrets(),
  })
  const area = await host.area("notes")
  const ready = Promise.withResolvers<string>()
  const snapshot = Promise.withResolvers<string>()
  const messages: string[] = []
  const connection = await area.connect({ kind: "person", id: "local" }, text => {
    messages.push(text)
    if (messages.length === 1) ready.resolve(text)
    else snapshot.resolve(text)
  })
  connection.receive('{"kind":"hello","format":1}')
  assert.deepEqual(JSON.parse(await ready.promise), { kind: "ready" })
  connection.receive('{"kind":"watch","id":1,"topic":{"part":"plugins"}}')
  assert.deepEqual(JSON.parse(await snapshot.promise), { kind: "value", id: 1, value: [] })
  const closing = host.close()
  connection.receive('{"kind":"watch","id":2,"topic":{"part":"plugins"}}')
  assert.equal(messages.length, 2)
  await assert.rejects(area.connect({ kind: "person", id: "local" }, () => {}), (error: unknown) => error instanceof Error && "code" in error && error.code === "host-closed")
  const report = await closing
  assert.equal(report.complete, true)
  const cleanup = connection.close()
  assert.equal(connection.close(), cleanup)
  await cleanup
  assert.equal(messages.length, 2)
})
