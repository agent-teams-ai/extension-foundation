import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { pluginFiles } from "../../../../fixtures/notes/src/db/plugin-files.ts"
import { ann, archiveOf, code, data, install, open, revisionOf } from "./host-support.ts"
import { encode } from "../features/packages/support.ts"

const target = "acme/a/review"
const input = { type: "object", properties: { title: { type: "string" } }, required: ["title"], additionalProperties: false } as const
const output = { type: "object", properties: { text: { type: "string" } }, required: ["text"], additionalProperties: false } as const

test("installed archive executes its own advisory contribution through the real file loader", async () => {
  const directory = await mkdtemp(join(tmpdir(), "ef-collect-archive-"))
  const given = data()
  const files = pluginFiles(directory)
  const archive = archiveOf("acme/a", {
    contributes: [{ id: "acme/a/reviewer", action: "collect", target, fields: {}, uses: [], file: "logic/write.js" }],
    opens: { places: [], items: [], events: [], operations: [{ id: target, exportName: "review", input, output, allow: ["collect"], uses: [], readOnly: true }] },
    state: [],
  }, { "logic/write.js": encode("export async function run(input) { return { text: 'review:' + input.title } }\n") })
  given.archives.set("acme/a", archive)
  const host = await open({ ...given, files })
  try {
    const area = await host.area("test")
    await install(area, "acme/a")
    assert.deepEqual(await area.call(target, { title: "draft" }, ann), [
      { source: "acme/a/reviewer", status: "finding", value: { text: "review:draft" } },
    ])
    await area.disable("acme/a", await revisionOf(area, "acme/a"), ann)
    assert.notEqual(await code(area.call(target, { title: "draft" }, ann)), "done")
  } finally {
    await host.close()
    await rm(directory, { recursive: true, force: true })
  }
})
