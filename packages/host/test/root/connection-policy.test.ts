import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { areaConnection } from "../../src/composition/area-connection.ts"
import type { ConnectionDisplayPolicy } from "../../src/index.ts"

test("the public area forwards only the application-supplied display policy to its connection owner", async () => {
  const display: ConnectionDisplayPolicy = { ordinaryDraftFields: [{ plugin: "hana/desk", state: "hana/desk/draft", field: "/text" }] }
  const policies: (ConnectionDisplayPolicy | undefined)[] = []
  const page = areaConnection({ area: "notes", run: Effect.runPromise, connections: {
    close: () => Effect.void,
    open: ({ area, by, display: policy }) => Effect.sync(() => {
      assert.equal(area, "notes"); assert.deepEqual(by, { kind: "person", id: "local" })
      policies.push(policy)
      return { receive: () => {}, close: async () => {} }
    }),
  } })
  await page.connect({ kind: "person", id: "local" }, () => {}, display)
  await page.connect({ kind: "person", id: "local" }, () => {})
  assert.equal(policies[0], display)
  assert.equal(policies[1], undefined)
})
