import assert from "node:assert/strict"
import { mkdir, readFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { checkPlugin, packPlugin } from "../../../src/features/authoring/index.ts"
import { plugin, read } from "./support.ts"

test("check against the released archive and apply the named-step correction literally", async () => {
  const created = await plugin()
  const original = await read(created.folder, "state.ts")
  const sample = (name: string) => readFile(new URL(`./stored-data/${name}`, import.meta.url), "utf8")
  await created.write("schemas.ts", await sample("schemas.ts"))
  await created.write("state.ts", `${original}\nimport { OldValue } from "./schemas.ts"\nexport const board = defineState("acme/sample/board", { value: OldValue, initial: { title: "", assignee: null } })\n`)
  const out = join(created.folder, "..", "out")
  await mkdir(out)
  const packed = await packPlugin({ trustProject: true, folder: created.folder, out })
  assert.ok(packed.ok && packed.file, JSON.stringify(packed))
  const against = packed.file
  const next = (await sample("state.ts")).replace('import { defineState } from "@extension-foundation/core"', "")
  const without = next.replace('steps: { "many-assignees": () => import("./many-assignees.ts") },', "")
  await created.write("state.ts", `${original}\n${without}`)
  const missing = await checkPlugin({ trustProject: true, folder: created.folder, against })
  assert.deepEqual(missing.problems.map(({ code, at }) => [code, at]), [["state-needs-step", "/state/acme/sample/board"]])
  assert.match(missing.problems[0]!.fix, /Value.Create\(OldValue\)/u)
  // Check without --against makes no claim about released data.
  assert.ok((await checkPlugin({ trustProject: true, folder: created.folder })).ok)
  const refused = await checkPlugin({ folder: created.folder, against })
  assert.deepEqual(refused.problems.map(({ code }) => code), ["project-trust-required"])
  await created.write("steps/convert-value.ts", (await sample("many-assignees.ts")).replace('"./schemas.ts"', '"../schemas.ts"'))
  const correctedState = next.replace('"many-assignees"', '"convert-value"').replace('"./many-assignees.ts"', '"./steps/convert-value.ts"')
  await created.write("state.ts", `${original}\n${correctedState}`)
  const corrected = await checkPlugin({ trustProject: true, folder: created.folder, against })
  assert.ok(corrected.ok, JSON.stringify(corrected))
  assert.deepEqual(corrected.problems, [])
  assert.deepEqual(corrected.warnings, [])
})
