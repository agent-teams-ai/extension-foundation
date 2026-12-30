import assert from "node:assert/strict"
import { mkdtemp, mkdir, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { inspectOwnerRuntime, matchesOwnerRuntime, ownerRuntimeGraph } from "../../../src/features/authoring/owner-runtime-graph.ts"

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


test("runtime graph rejects different logical and physical symlink dependency resolution", async () => {
  const root = await mkdtemp(join(tmpdir(), "owner-symlink-"))
  const owner = join(root, "physical/owner"), physicalDep = join(root, "physical/node_modules/@test/dep")
  const logicalDep = join(root, "project/node_modules/@test/dep"), logicalOwner = join(root, "project/node_modules/@test/owner")
  await mkdir(owner, { recursive: true }); await mkdir(physicalDep, { recursive: true }); await mkdir(logicalDep, { recursive: true })
  await writeFile(join(owner, "package.json"), JSON.stringify({ name: "@test/owner", version: "1.0.0", type: "module", exports: "./index.js", dependencies: { "@test/dep": "1.0.0" } }))
  await writeFile(join(owner, "index.js"), `export { value } from "@test/dep"`)
  for (const [folder, value] of [[physicalDep, "physical"], [logicalDep, "logical"]]) {
    await writeFile(join(folder!, "package.json"), JSON.stringify({ name: "@test/dep", version: "1.0.0", type: "module", exports: "./index.js" }))
    await writeFile(join(folder!, "index.js"), `export const value = ${JSON.stringify(value)}`)
  }
  await symlink(owner, logicalOwner, "dir")
  await assert.rejects(inspectOwnerRuntime(join(root, "project"), "@test/owner"), /resolves ambiguously/u)
})


test("sandbox graph must match each admitted edge", async () => {
  const expected = await ownerRuntimeGraph(await project(true), "@test/owner")
  const actual = structuredClone(expected)
  const key = Object.keys(actual).find((name) => name.endsWith("owner/index.js"))!
  assert.equal(matchesOwnerRuntime(expected, actual, "/guard.ts"), true)
  actual[key]!.imports[0]!.path = "other/package.js"
  assert.equal(matchesOwnerRuntime(expected, actual, "/guard.ts"), false)
})
