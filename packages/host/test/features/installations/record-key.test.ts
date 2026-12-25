import assert from "node:assert/strict"
import test from "node:test"
import { prefixRange, recordKey } from "../../../src/features/installations/domain/record-key.ts"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"

test("3: areas and plugins whose names extend each other do not share a range", async () => {
  const storage = createMemoryStorage()
  for (const [area, plugin] of [
    ["a", "x"],
    ["a", "x/y"],
    ["a/b", "x"],
  ] as const) {
    await storage.save({
      kind: "installation",
      key: recordKey(area, plugin),
      value: null,
      expected: "absent",
    })
  }
  const keys = async (prefix: string) => (await storage.list("installation", prefixRange(prefix))).map(({ key }) => key)
  assert.deepEqual(await keys(recordKey("a")), ["a/x%2Fy/", "a/x/"])
  assert.deepEqual(await keys(recordKey("a/b")), ["a%2Fb/x/"])
  assert.deepEqual(await keys(recordKey("a", "x")), ["a/x/"])
  assert.equal(recordKey("team 1", "acme/projects"), "team%201/acme%2Fprojects/")
  assert.throws(() => recordKey(""), TypeError)
  assert.throws(() => recordKey("\ud800"), TypeError)
})

test("4: keys are listed in byte order", async () => {
  const storage = createMemoryStorage()
  for (const key of ["aB/", "a/", "a%2F/", "a-b/"]) {
    await storage.save({ kind: "state", key, value: null, expected: "absent" })
  }
  const listed = await storage.list("state", { from: "a", to: "b" })
  assert.deepEqual(
    listed.map(({ key }) => key),
    ["a%2F/", "a-b/", "a/", "aB/"],
  )
})
