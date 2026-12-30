import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { packageClosure, packageContent } from "../../../src/features/packing/owner-files.ts"

test("closure identifies changed and missing transitives with unchanged direct owner bytes", async () => {
  const root = await mkdtemp(join(tmpdir(), "owner-closure-"))
  const owner = join(root, "owner"), nested = join(owner, "node_modules/@test/nested")
  await mkdir(nested, { recursive: true })
  await writeFile(join(owner, "package.json"), JSON.stringify({ name: "@test/owner", version: "1.0.0", dependencies: { "@test/nested": "1.0.0" } }))
  await writeFile(join(owner, "index.js"), `export * from "@test/nested"`)
  await writeFile(join(nested, "package.json"), JSON.stringify({ name: "@test/nested", version: "1.0.0" }))
  await writeFile(join(nested, "index.js"), `export const value = "string"`)
  const direct = await packageContent(owner), first = await packageClosure(owner, "@test/owner")
  await writeFile(join(nested, "index.js"), `export const value = 42`)
  assert.equal(await packageContent(owner), direct)
  assert.notDeepEqual(await packageClosure(owner, "@test/owner"), first)
  await writeFile(join(nested, "package.json"), JSON.stringify({ name: "@test/nested", version: "1.0.1" }))
  await assert.rejects(packageClosure(owner, "@test/owner"), /does not satisfy its declared range/u)
  await writeFile(join(owner, "package.json"), JSON.stringify({ name: "@test/owner", version: "1.0.0", dependencies: { "@test/nested": "^1.0.0" } }))
  assert.equal((await packageClosure(owner, "@test/owner"))[0]?.version, "1.0.1")
  await writeFile(join(owner, "package.json"), JSON.stringify({ name: "@test/owner", version: "1.0.0", dependencies: { "@test/nested": "1.0.0" } }))
  await writeFile(join(nested, "package.json"), JSON.stringify({ name: "@test/nested", version: "1.0.0+changed" }))
  await assert.rejects(packageClosure(owner, "@test/owner"), /does not satisfy its declared range/u)
  await rm(nested, { recursive: true })
  await assert.rejects(packageClosure(owner, "@test/owner"), /not installed/u)
})

test("static managed drift detects changed or missing transitive bytes", async () => {
  const { mkdir, writeFile } = await import("node:fs/promises")
  const { packContract, contractInput } = await import("../../../src/features/packing/index.ts")
  const { localContractProblems } = await import("../../../src/features/packing/drift.ts")
  const root = await mkdtemp(join(tmpdir(), "owner-drift-"))
  const app = join(root, "node_modules/@test/app"), nested = join(app, "node_modules/@test/nested")
  const sdk = join(root, "node_modules/@acme/projects-contract"), stored = join(root, "contracts/owner-acme/plugin-projects/v-1.0.0")
  await mkdir(nested, { recursive: true }); await mkdir(sdk, { recursive: true }); await mkdir(stored, { recursive: true })
  await writeFile(join(app, "package.json"), JSON.stringify({ name: "@test/app", version: "1.0.0", dependencies: { "@test/nested": "1.0.0" } }))
  await writeFile(join(app, "index.js"), "export const owner = 1")
  await writeFile(join(nested, "package.json"), JSON.stringify({ name: "@test/nested", version: "1.0.0" }))
  await writeFile(join(nested, "index.js"), "export const nested = 1")
  await writeFile(join(sdk, "package.json"), JSON.stringify({ name: "@acme/projects-contract", version: "1.0.0" }))
  await writeFile(join(root, "package.json"), JSON.stringify({ dependencies: { "@acme/projects-contract": "file:contracts/owner-acme/plugin-projects/v-1.0.0/contract.tgz" } }))
  const id = "app/files.read"
  const reference = { id, kind: "capability" as const, package: "@test/app", version: "1.0.0", entry: "@test/app", path: ["read"],
    digest: await packageContent(app), closure: await packageClosure(app, "@test/app") }
  const manifest = { format: 1 as const, id: "acme/projects", version: "1.0.0", title: "Projects", builtWith: "0.2.0",
    contributes: [], needs: [{ id, contract: `sha256:${"b".repeat(64)}` }], requires: [], settings: [], environment: [], files: [], state: [],
    opens: { places: [], items: [], events: [], operations: [{ id: "acme/projects/call", exportName: "call", input: { type: "object" },
      output: { type: "object" }, allow: ["check" as const], uses: [{ id }], contractReferences: { format: 1 as const, entries: [reference] } }] } }
  await writeFile(join(stored, "source.json"), contractInput(manifest))
  await writeFile(join(stored, "contract.tgz"), await packContract(manifest))
  assert.deepEqual(await localContractProblems(root), [])
  await writeFile(join(nested, "index.js"), "export const nested = 2")
  assert.deepEqual((await localContractProblems(root)).map((problem) => problem.code), ["contract-owner-drift"])
  await rm(nested, { recursive: true })
  assert.deepEqual((await localContractProblems(root)).map((problem) => problem.code), ["contract-owner-unreadable"])
})


test("owner closure records missing optional dependencies and rejects unsupported specs", async () => {
  const root = await mkdtemp(join(tmpdir(), "owner-optional-"))
  await writeFile(join(root, "package.json"), JSON.stringify({ name: "@test/owner", version: "1.0.0", dependencies: { "@test/optional": "2.0.0" }, optionalDependencies: { "@test/optional": "^1.0.0" }, peerDependencies: { "@test/peer": "^2.0.0" }, peerDependenciesMeta: { "@test/peer": { optional: true } } }))
  assert.deepEqual(await packageClosure(root, "@test/owner"), [
    { path: ["@test/owner", "@test/optional"], absent: true }, { path: ["@test/owner", "@test/peer"], absent: true },
  ])
  await writeFile(join(root, "package.json"), JSON.stringify({ name: "@test/owner", version: "1.0.0", dependencies: { "@test/other": "file:../other" } }))
  await assert.rejects(packageClosure(root, "@test/owner"), /unsupported range/u)
})
