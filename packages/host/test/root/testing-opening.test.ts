import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { areaConnection } from "../../src/composition/area-connection.ts"
import { withTestOpening, type OpeningOwner } from "../../src/testing.ts"
import type { Connections } from "../../src/features/connections/contracts/connections.ts"
import type { AssetDelivery } from "../../src/features/connections/index.ts"

test("trusted TEST display binds distinct native openings; page-shaped input cannot supply an observer", async () => {
  const values: OpeningOwner[] = []
  const granted: OpeningOwner[] = []
  const connections = { open: (_area: string, _by: unknown, _send: unknown, _display: unknown, observe?: (owner: OpeningOwner) => void) => Effect.sync(() => {
    const owner = { connectionOpen: () => true } as OpeningOwner
    granted.push(owner)
    observe?.(owner)
    return { receive: () => {}, close: async () => {} }
  }) } as unknown as Connections<AssetDelivery>
  const area = areaConnection({ run: Effect.runPromise, connections, area: "test" })
  const by = { kind: "person" as const, id: "alice" }
  const raw = JSON.parse("{\"openingOwner\":\"spoofed\"}") as Parameters<typeof area.connect>[2]
  await area.connect(by, () => {}, raw)
  assert.equal(values.length, 0)
  await area.connect(by, () => {}, withTestOpening({}, (owner) => { values.push(owner) }))
  await area.connect(by, () => {}, withTestOpening({}, (owner) => { values.push(owner) }))
  assert.deepEqual(values, granted.slice(1))
  assert.notEqual(values[0], values[1])
})
