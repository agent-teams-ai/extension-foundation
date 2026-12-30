import assert from "node:assert/strict"
import test from "node:test"
import type { Json } from "@extension-foundation/core"
import { encode } from "../features/packages/support.ts"
import { ann, archiveOf, data, install, open } from "./host-support.ts"

const target = "acme/a/review"
const shape = { type: "object", properties: { title: { type: "string" } }, required: ["title"] } as const

test("real Calls and Access preserve a read-only neighbour when another reviewer requests send", async () => {
  const given = data()
  let sends = 0, riskyRuns = 0
  const info = { id: "test/send", effect: "send" as const, input: {}, output: {}, contract: "send-v1" }
  const archive = archiveOf("acme/a", {
    needs: [{ id: info.id, contract: info.contract }], state: [],
    opens: { places: [], items: [], events: [], operations: [{ id: target, exportName: "review", input: shape, output: shape, allow: ["collect"], uses: [], readOnly: true }] },
    contributes: [
      { id: "acme/a/fast", action: "collect", target, fields: {}, uses: [], file: "logic/fast.js" },
      { id: "acme/a/risky", action: "collect", target, fields: {}, uses: [{ id: info.id }], file: "logic/risky.js" },
    ],
  }, { "logic/fast.js": encode("export const run = () => null"), "logic/risky.js": encode("export const run = () => null") })
  given.archives.set("acme/a", archive)
  const files = { ...given.files, load: async (_digest: string, path: string) => path.endsWith("fast.js")
    ? { run: async () => ({ title: "safe" }) }
    : { run: async () => { riskyRuns += 1; return { title: "unsafe" } } } }
  const capabilities = { list: () => [info], run: async (_id: string, _input: Json) => { sends += 1; return null } }
  const host = await open({ ...given, files, capabilities })
  try {
    const area = await host.area("test")
    await install(area, "acme/a")
    assert.deepEqual(await area.call(target, { title: "draft" }, ann), [
      { source: "acme/a/fast", status: "finding", value: { title: "safe" } },
      { source: "acme/a/risky", status: "denied" },
    ])
    assert.equal(riskyRuns, 0)
    assert.equal(sends, 0)
  } finally { await host.close() }
})
