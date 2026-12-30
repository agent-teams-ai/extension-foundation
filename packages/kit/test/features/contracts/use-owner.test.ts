import assert from "node:assert/strict"
import { mkdir, readFile, readdir, symlink, writeFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { canonicalJson } from "@extension-foundation/core"
import { useContract } from "../../../src/features/contracts/index.ts"
import { packArchive, packageClosure, packageContent } from "../../../src/features/packing/index.ts"
import { packedCore, pnpm, temporary } from "./support.ts"
import { ownerInputs } from "../../../src/features/authoring/index.ts"

test("trusted managed use checks exact owner bytes and the selected descriptor before writing", async () => {
  const root = await temporary()
  const core = await packedCore()
  const project = { name: "owner-use-test", version: "1.0.0", type: "module", private: true,
    dependencies: { "@extension-foundation/core": core, typebox: "1.4.12" } as Record<string, string>,
    devDependencies: { typescript: "7.0.2" } }
  await writeFile(join(root, "package.json"), JSON.stringify(project))
  await pnpm(["install", "--offline", "--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies"], root)
  const owner = join(root, "node_modules/@test/owner")
  await mkdir(owner, { recursive: true })
  project.dependencies["@test/owner"] = "1.0.0"
  await writeFile(join(root, "package.json"), JSON.stringify(project))
  const before = await readFile(join(root, "package.json"), "utf8")
  await writeFile(join(owner, "package.json"), JSON.stringify({ name: "@test/owner", version: "1.0.0", type: "module", exports: { types: "./index.d.ts", import: "./index.js" },
    dependencies: { "@extension-foundation/core": "0.2.0", typebox: "1.4.12" } }))
  const source = `import {defineOperation} from "@extension-foundation/core"; import {Type} from "typebox";\n` +
    `const input=Type.Object({id:Type.String()}); export const right=defineOperation("app/core/right",{input,output:Type.String(),object:"none"});\n` +
    `export const wrong=defineOperation("app/core/wrong",{input,output:Type.String(),object:"none"});\n`
  await writeFile(join(owner, "index.js"), source)
  await writeFile(join(owner, "index.d.ts"), `export declare const right: unknown; export declare const wrong: unknown;\n`)
  // The only public owner import is in plugin.ts. A lazy implementation is not an owner graph.
  await writeFile(join(root, "plugin.ts"), `import { right } from "@test/owner"; void right; void import("./handler.js");\n`)
  await writeFile(join(root, "handler.js"), `import "@test/not-an-owner";\n`)
  assert.ok((await ownerInputs(root)).some((input) => input.package === "@test/owner"))
  // A local import used only for types is external in esbuild's metafile; its own owner edges still count.
  await writeFile(join(root, "plugin.ts"), `import { helper } from "./helper"; void helper; void import("./handler.js");\n`)
  await writeFile(join(root, "helper.ts"), `import { definition } from "./definitions"; export type D = typeof definition; export const helper = 1;\n`)
  await writeFile(join(root, "definitions.ts"), `import { right } from "@test/owner"; export const definition = right;\n`)
  assert.ok((await ownerInputs(root)).some((input) => input.package === "@test/owner"))
  await writeFile(join(root, "definitions.ts"), `import "@test/undeclared"; export const definition = 1;\n`)
  await assert.rejects(ownerInputs(root), /owner import @test\/undeclared is not a declared dependency/u)
  await writeFile(join(root, "helper.ts"), `import { definition } from "../outside"; export type D = typeof definition; export const helper = 1;\n`)
  await assert.rejects(ownerInputs(root), /leaves the plugin folder/u)
  const other = await temporary()
  await writeFile(join(other, "outside.ts"), `export const definition = 1;\n`)
  await symlink(join(other, "outside.ts"), join(root, "outside.ts"))
  await writeFile(join(root, "helper.ts"), `import { definition } from "./outside"; export type D = typeof definition; export const helper = 1;\n`)
  await assert.rejects(ownerInputs(root), /leaves the plugin folder/u)
  await writeFile(join(root, "helper.ts"), `import { definition } from ${JSON.stringify(join(other, "outside"))}; export type D = typeof definition; export const helper = 1;\n`)
  await assert.rejects(ownerInputs(root), /leaves the plugin folder/u)
  await writeFile(join(root, "helper.ts"), `import { definition } from "./definitions"; export type D = typeof definition; export const helper = 1;\n`)
  await writeFile(join(root, "definitions.ts"), `import { right } from "@test/owner"; export const definition = right;\n`)
  project.dependencies["@test/owner"] = "1.0.1"
  await writeFile(join(root, "package.json"), JSON.stringify(project))
  await assert.rejects(ownerInputs(root), /does not satisfy its declared range/u)
  project.dependencies["@test/owner"] = "1.0.0"
  await writeFile(join(root, "package.json"), before)
  let digest = await packageContent(owner)
  const closure = await packageClosure(owner, "@test/owner")
  const id = "app/core/right"
  const shape = { input: { type: "object", properties: { id: { type: "string" } }, required: ["id"] }, output: { type: "string" } }
  const digestBytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalJson(shape)))
  const contract = `sha256:${Buffer.from(digestBytes).toString("hex")}`
  const archive = async (member: string): Promise<string> => {
    const ref = { id, kind: "operation" as const, package: "@test/owner", version: "1.0.0", entry: "@test/owner", path: [member], digest, closure }
    const manifest = { format: 1 as const, id: "alice/sample", version: "1.0.0", title: "Sample", builtWith: "0.2.0", contributes: [],
      needs: [{ id, contract }], requires: [], settings: [], environment: [], files: [], state: [],
      opens: { places: [], items: [], events: [], operations: [{ id: "alice/sample/call", exportName: "call", input: { type: "object" },
        output: { type: "object" }, allow: ["check" as const], uses: [{ id }], contractReferences: { format: 1 as const, entries: [ref] } }] } }
    const file = join(root, `${member}.tgz`)
    await writeFile(file, await packArchive({ manifest, files: new Map() }))
    return file
  }
  const right = await archive("right"), wrong = await archive("wrong"), missing = await archive("missing")
  assert.equal((await useContract({ folder: root, target: right })).problems[0]?.code, "project-trust-required")
  const undeclared = JSON.parse(before) as { dependencies: Record<string, string> }
  delete undeclared.dependencies["@test/owner"]
  await writeFile(join(root, "package.json"), JSON.stringify(undeclared))
  const undeclaredBefore = await readFile(join(root, "package.json"), "utf8")
  assert.equal((await useContract({ folder: root, target: right, trustProject: true })).problems[0]?.code, "contract-owner-unverified")
  assert.equal(await readFile(join(root, "package.json"), "utf8"), undeclaredBefore)
  await writeFile(join(root, "package.json"), before)
  for (const specifier of ["1.0.1", `file:${wrong}`]) {
    const mismatched = JSON.parse(before) as { dependencies: Record<string, string> }
    mismatched.dependencies["@test/owner"] = specifier
    await writeFile(join(root, "package.json"), JSON.stringify(mismatched))
    const unchanged = await readFile(join(root, "package.json"), "utf8")
    assert.equal((await useContract({ folder: root, target: right, trustProject: true })).problems[0]?.code, "contract-owner-unverified")
    assert.equal(await readFile(join(root, "package.json"), "utf8"), unchanged)
    assert.equal((await readdir(root)).includes("contracts"), false)
  }
  await writeFile(join(root, "package.json"), before)
  for (const target of [wrong, missing]) {
    assert.equal((await useContract({ folder: root, target, trustProject: true })).problems[0]?.code, "contract-owner-unverified")
    assert.equal(await readFile(join(root, "package.json"), "utf8"), before)
    assert.equal((await readdir(root)).includes("contracts"), false)
  }
  await writeFile(join(owner, "index.js"), `${source}\n// same version, changed bytes\n`)
  assert.equal((await useContract({ folder: root, target: right, trustProject: true })).problems[0]?.code, "contract-owner-unverified")
  assert.equal(await readFile(join(root, "package.json"), "utf8"), before)
  await writeFile(join(owner, "index.js"), `${source}\nexport const duplicate=defineOperation("app/core/right",{input,output:Type.String(),object:"none"});\n`)
  digest = await packageContent(owner)
  const ambiguous = await archive("right")
  assert.equal((await useContract({ folder: root, target: ambiguous, trustProject: true })).problems[0]?.code, "contract-owner-unverified")
  assert.equal(await readFile(join(root, "package.json"), "utf8"), before)
  await writeFile(join(owner, "index.js"), source)
  digest = await packageContent(owner)
  await archive("right")
  const accepted = await useContract({ folder: root, target: right, trustProject: true })
  assert.equal(accepted.ok, true, JSON.stringify(accepted))
  assert.ok(accepted.file)
})
