import assert from "node:assert/strict"
import { mkdtemp, mkdir, realpath, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"
import { inspectOwnerTypes, verifyOwnerTypeEdges } from "../../../src/features/authoring/owner-type-graph.ts"

test("TS7 declaration graph resolves exported types and rejects missing transitive imports", async () => {
  const folder = await mkdtemp(join(tmpdir(), "owner-types-"))
  const modules = join(folder, "node_modules")
  const owner = join(modules, "@test/owner")
  await mkdir(owner, { recursive: true })
  const compiler = dirname(fileURLToPath(import.meta.resolve("typescript/package.json")))
  await symlink(compiler, join(modules, "typescript"), "dir")
  await writeFile(join(owner, "package.json"), JSON.stringify({ name: "@test/owner", version: "1.0.0", type: "module", exports: { types: "./index.d.ts" } }))
  await writeFile(join(owner, "index.d.ts"), "export interface Value { label: string }\n")
  const files = await inspectOwnerTypes(folder, ["@test/owner"], 30000)
  assert.ok(files.includes(await realpath(join(owner, "index.d.ts"))))
  const declaration = await realpath(join(owner, "index.d.ts"))
  await verifyOwnerTypeEdges([declaration], [owner], [])
  const hoisted = join(modules, "@test/undeclared")
  await mkdir(hoisted, { recursive: true })
  await writeFile(join(hoisted, "package.json"), JSON.stringify({ name: "@test/undeclared", version: "1.0.0", types: "./index.d.ts" }))
  await writeFile(join(hoisted, "index.d.ts"), "export interface Value {}\n")
  await writeFile(join(owner, "index.d.ts"), `export type { Value } from "@test/undeclared";\n`)
  await assert.rejects(verifyOwnerTypeEdges([declaration], [owner], []), /undeclared/u)
  await writeFile(join(owner, "index.d.ts"), `export type { Value } from "@test/missing";\n`)
  await assert.rejects(inspectOwnerTypes(folder, ["@test/owner"], 30000), /could not be resolved/u)
})
