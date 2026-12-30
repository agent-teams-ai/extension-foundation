import assert from "node:assert/strict"
import { mkdtemp, mkdir, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { inspectOwnerRuntime } from "../../../src/features/authoring/owner-runtime-graph.ts"

const project = async (declared: boolean, source = `export { value } from "@test/dep"`) => {
  const folder = await mkdtemp(join(tmpdir(), "owner-graph-"))
  const owner = join(folder, "node_modules/@test/owner")
  const dep = join(folder, "node_modules/@test/dep")
  await mkdir(owner, { recursive: true }); await mkdir(dep, { recursive: true })
  await writeFile(join(owner, "package.json"), JSON.stringify({ name: "@test/owner", version: "1.0.0", type: "module", exports: "./index.js", ...(declared ? { dependencies: { "@test/dep": "1.0.0" } } : {}) }))
  await writeFile(join(owner, "index.js"), source)
  await writeFile(join(dep, "package.json"), JSON.stringify({ name: "@test/dep", version: "1.0.0", type: "module", exports: "./index.js" }))
  await writeFile(join(dep, "index.js"), `export const value = "ok"`)
  return folder
}

test("runtime graph admits declared exports and rejects hoisted undeclared imports", async () => {
  assert.equal((await inspectOwnerRuntime(await project(true), "@test/owner")).length, 2)
  await assert.rejects(inspectOwnerRuntime(await project(false), "@test/owner"), /undeclared/u)
})

test("runtime graph rejects dynamic loading even with a literal target", async () => {
  await assert.rejects(inspectOwnerRuntime(await project(true, `export const value = import("@test/dep")`), "@test/owner"), /dynamic owner import/u)
})

test("runtime graph rejects an aliased evaluator", async () => {
  await assert.rejects(inspectOwnerRuntime(await project(false, `const load = eval; export const value = load("42")`), "@test/owner"), /unsupported owner loader/u)
})

test("a package named typebox is not trusted merely by name and version", async () => {
  const folder = await mkdtemp(join(tmpdir(), "owner-base-"))
  const fake = join(folder, "node_modules/typebox")
  await mkdir(fake, { recursive: true })
  await writeFile(join(fake, "package.json"), JSON.stringify({ name: "typebox", version: "1.4.12", type: "module", exports: "./index.js" }))
  await writeFile(join(fake, "index.js"), `const load = eval; export const value = load("42")`)
  await assert.rejects(inspectOwnerRuntime(folder, "typebox"), /unsupported owner loader/u)
})

test("runtime graph rejects computed executable property lookup", async () => {
  await assert.rejects(inspectOwnerRuntime(await project(false, `const key = ["con", "structor"].join(""); export const value = (() => {})[key]("return 42")()`), "@test/owner"), /unsupported owner computed access/u)
})
