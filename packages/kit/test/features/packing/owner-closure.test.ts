import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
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
  const sdkOwner = join(sdk, "node_modules/@test/app"), sdkNested = join(sdkOwner, "node_modules/@test/nested")
  await mkdir(sdkNested, { recursive: true })
  await writeFile(join(sdkOwner, "package.json"), JSON.stringify({ name: "@test/app", version: "1.0.0", dependencies: { "@test/nested": "1.0.0" } }))
  await writeFile(join(sdkOwner, "index.js"), "export const owner = 1")
  await writeFile(join(sdkNested, "package.json"), JSON.stringify({ name: "@test/nested", version: "1.0.0" }))
  await writeFile(join(sdkNested, "index.js"), "export const nested = 1")
  await writeFile(join(root, "package.json"), JSON.stringify({ dependencies: { "@acme/projects-contract": "file:contracts/owner-acme/plugin-projects/v-1.0.0/contract.tgz", "@test/app": "1.0.0" } }))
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
  const projectFile = join(root, "package.json"), original = await readFile(projectFile, "utf8")
  await writeFile(projectFile, original.replace('"@test/app":"1.0.0"', '"@test/app":"1.0.1"'))
  assert.deepEqual((await localContractProblems(root)).map((problem) => problem.code), ["contract-owner-drift"])
  await writeFile(projectFile, original)
  await writeFile(join(nested, "index.js"), "export const nested = 2")
  assert.deepEqual((await localContractProblems(root)).map((problem) => problem.code), ["contract-owner-drift"])
  await writeFile(join(nested, "index.js"), "export const nested = 1")
  await writeFile(join(sdkNested, "index.js"), "export const nested = 2")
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

test("direct owner declarations match the installed version or exact local archive bytes", async () => {
  const { generateContract, packContract, verifyProjectOwner } = await import("../../../src/features/packing/index.ts")
  const root = await mkdtemp(join(tmpdir(), "direct-owner-")), owner = join(root, "node_modules/@test/owner")
  await mkdir(owner, { recursive: true })
  const base = { format: 1 as const, id: "test/owner", version: "1.0.0", title: "Owner", builtWith: "0.2.0", contributes: [], needs: [], requires: [],
    state: [], settings: [], environment: [], files: [], opens: { places: [], items: [], operations: [], events: [] } }
  for (const [name, bytes] of generateContract(base)) await writeFile(join(owner, name), bytes)
  const digest = await packageContent(owner), archive = join(root, "owner.tgz")
  await writeFile(archive, await packContract(base))
  const project = async (specifier: string, extra?: string): Promise<void> => writeFile(join(root, "package.json"), JSON.stringify({
    dependencies: { "@test/owner": specifier }, ...(extra === undefined ? {} : { devDependencies: { "@test/owner": extra } }),
  }))
  await project("1.0.0")
  await verifyProjectOwner(root, "@test/owner", "1.0.0", digest)
  await assert.rejects(verifyProjectOwner(root, "@test/owner", "1.0.1", digest), /does not satisfy/u)
  await project("^1.0.0")
  await verifyProjectOwner(root, "@test/owner", "1.0.1", digest)
  await project(`file:${archive}`)
  await verifyProjectOwner(root, "@test/owner", "1.0.0", digest)
  const altered = { ...base, opens: { ...base.opens, places: [{ id: "test/owner/p", exportName: "p", kind: "tab", input: { type: "object" } }] } }
  await writeFile(archive, await packContract(altered))
  await assert.rejects(verifyProjectOwner(root, "@test/owner", "1.0.0", digest), /archive differs/u)
  await project("workspace:*")
  await assert.rejects(verifyProjectOwner(root, "@test/owner", "1.0.0", digest), /unsupported declaration/u)
  await project("1.0.0", "1.0.1")
  await assert.rejects(verifyProjectOwner(root, "@test/owner", "1.0.0", digest), /conflicting declaration/u)
})
