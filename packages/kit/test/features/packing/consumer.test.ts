import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { isAbsolute, join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { readManifest } from "@extension-foundation/core"
import type { Manifest, ManifestContractReference } from "@extension-foundation/core"
import { createProcessExecutor } from "node-or-bun"
import { createNodeProcessAdapter } from "node-or-bun/node"
import { generateContract, packageClosure, packageContent } from "../../../src/features/packing/index.ts"

const core = fileURLToPath(new URL("../../../../core/", import.meta.url))
const chain = join(core, "test", "features", "contract", "chain")
const manifests = join(core, "test", "features", "manifest")

const executor = createProcessExecutor(createNodeProcessAdapter())
const environment = Object.fromEntries(
  Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined))

const run = async (args: readonly string[], cwd: string): Promise<string> => {
  const result = await executor.run({
    command: process.execPath, args: [...args], cwd, environment,
    timeoutMs: 180_000, strictUtf8: true, maxCaptureBytesTotal: 4 * 1024 * 1024,
  })
  assert.equal(result.exitCode, 0, `${args.join(" ")}\n${result.stdout}\n${result.stderr}`)
  return result.stdout
}

const pnpm = async (args: readonly string[], cwd: string): Promise<void> => {
  const executable = process.env["npm_execpath"]
  assert.ok(executable !== undefined && isAbsolute(executable), "run this test through the repository's pnpm")
  await run([executable, ...args], cwd)
}

const fixtureManifest = async (name: string): Promise<Manifest> => {
  const reading = readManifest(await readFile(join(manifests, `${name}.manifest.json`)))
  assert.ok(reading.ok, JSON.stringify(reading))
  return reading.manifest
}

/** The history plugin of the chain, with a state that others may read and a spot that others may add to. */
const readableHistory = async (): Promise<Manifest> => {
  const history = await fixtureManifest("history")
  const state = {
    id: "bob/history/refreshed", exportName: "refreshed", value: { type: "string" }, initial: "", keep: "always" as const,
    for: "person" as const, allow: ["read" as const],
  }
  const row = {
    id: "bob/history/row", exportName: "rowSpot", kind: "spot", at: ["before" as const, "after" as const],
    input: { type: "object", required: ["id"], properties: { id: { type: "string" } } },
  }
  // Names that the generated module itself could have taken.
  const named = ["Type", "core", "defineOperation"].map((exportName) => (
    { id: `bob/history/named-${exportName.toLowerCase()}`, exportName, kind: "tab", input: { type: "object" } }
  ))
  return { ...history, state: [state], opens: { ...history.opens, places: [...history.opens.places, row, ...named] } }
}

const packedContract = async (root: string, manifest: Manifest): Promise<string> => {
  const folder = join(root, manifest.id.replace("/", "-"))
  await mkdir(folder, { recursive: true })
  for (const [path, bytes] of generateContract(manifest)) {
    await writeFile(join(folder, path), bytes)
  }
  const out = join(folder, "packed")
  await pnpm(["pack", "--pack-destination", out], folder)
  const [archive] = await readdir(out)
  assert.ok(archive !== undefined)
  return `file:${join(out, archive)}`
}

const rewritten = (text: string): string =>
  text.replaceAll(/"(?:\.\.\/)+src\/features\/contract\/index\.ts"/gu, "\"@extension-foundation/core\"")

/** The plugin of the chain as written against contract packages instead of the sources of others. */
const contracted = (text: string): string => rewritten(text)
  .replaceAll("\"../projects/contract.ts\"", "\"@acme/projects-contract\"")
  .replaceAll("\"../history/contract.ts\"", "\"@bob/history-contract\"")

const FOREIGN_STATE = `import { defineNeeds, type Ctx } from "@extension-foundation/core"
import { refreshed } from "@bob/history-contract"
const needs = defineNeeds(refreshed)
export async function run(_input: {}, ctx: Ctx<{ needs: typeof needs }>) {
  const when: string = await ctx.state(refreshed).read()
  // @ts-expect-error a foreign state has no set
  await ctx.state(refreshed).set(when)
}
`

const TYPED_CONTRACTS = `import type { In } from "@extension-foundation/core"
import { createTask, projectTabs } from "@acme/projects-contract"
import { historyTab, rowSpot, Type, core, defineOperation } from "@bob/history-contract"
export const named = [Type.link({}), core.link({}), defineOperation.link({})]
export const task: In<typeof createTask> = { projectId: "p", title: "t" }
// @ts-expect-error the input of a foreign operation is typed
export const wrong: In<typeof createTask> = { projectId: 1, title: "t" }
export const changed = historyTab.change("shorter", { title: "Log" })
// @ts-expect-error the fields of a foreign item are typed
export const badChange = historyTab.change("shorter", { title: 1 })
export const link = projectTabs.link({ projectId: "p" })
// @ts-expect-error the input of a foreign place is typed
export const badLink = projectTabs.link({ project: "p" })
const view = async () => ({ mount: () => undefined })
export const added = rowSpot.add("note", { at: "after", view })
// @ts-expect-error the spot does not allow this way
export const badWay = rowSpot.add("note", { at: "instead", view })
`

const DESCRIBE = `import { createHash } from "node:crypto"
import { canonicalJson, describePlugin } from "@extension-foundation/core"
const folder = process.argv[2]
const { default: plugin } = await import(folder + "/plugin.ts")
const state = await import(folder + "/state.ts")
const named = (load) => /import\\("\\.\\/([\\w-]+)\\.ts"\\)/.exec(load.toString())[1]
const described = describePlugin({
  plugin, definitions: Object.entries(state),
  identity: { version: "1.0.0", title: "Rules", builtWith: "0.2.0" },
  fileOf: (load) => "logic/" + named(load) + ".js",
  viewOf: (load) => ({ web: "views/" + named(load) + ".js", html: false }),
  installed: [{ plugin: "acme/projects", version: "1.0.0" }, { plugin: "bob/history", version: "1.0.0" }],
  environment: [], files: [], sha256: (text) => createHash("sha256").update(text).digest("hex"),
})
if (!described.ok) throw new Error(JSON.stringify(described.problems))
process.stdout.write(canonicalJson(JSON.parse(JSON.stringify(described.manifest))))
`

const prepare = async (root: string): Promise<string> => {
  const tarballs = join(root, "tarballs")
  // The core is built already. Its prepack script would rebuild it under the tests of other packages.
  await pnpm(["pack", "--config.ignore-scripts=true", "--pack-destination", tarballs], core)
  const [coreArchive] = await readdir(tarballs)
  assert.ok(coreArchive !== undefined)
  const coreSpec = `file:${join(tarballs, coreArchive)}`
  const consumer = join(root, "consumer")
  await mkdir(join(consumer, "rules"), { recursive: true })
  const project = { name: "carol-rules", private: true, type: "module", dependencies: {
    "@extension-foundation/core": coreSpec, typebox: "1.4.12", typescript: "7.0.2",
  } as Record<string, string> }
  const save = async (): Promise<void> => writeFile(join(consumer, "package.json"), JSON.stringify(project))
  await save()
  await pnpm(["install", "--offline", "--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies"], consumer)

  // Install a real synthetic owner package before deriving references from its public exports.
  const owner = join(consumer, "owner-source")
  await mkdir(owner)
  await writeFile(join(owner, "package.json"), JSON.stringify({ name: "@test/chain-owner", version: "1.0.0", type: "module",
    exports: { types: "./dist/index.d.ts", import: "./dist/index.js" }, files: ["dist"],
    peerDependencies: { "@extension-foundation/core": "0.2.0", typebox: "1.4.12" } }))
  await writeFile(join(owner, "index.ts"), rewritten(await readFile(join(chain, "app.ts"), "utf8")))
  await run([join(consumer, "node_modules", "typescript", "bin", "tsc"), "--ignoreConfig", "--module", "nodenext",
    "--moduleResolution", "nodenext", "--target", "es2024", "--declaration", "--outDir", "dist", "index.ts"], owner)
  const ownerOut = join(owner, "packed")
  await pnpm(["pack", "--pack-destination", ownerOut], owner)
  const [ownerArchive] = await readdir(ownerOut)
  assert.ok(ownerArchive !== undefined)
  project.dependencies["@test/chain-owner"] = `file:${join(ownerOut, ownerArchive)}`
  await writeFile(join(consumer, "pnpm-workspace.yaml"), `overrides:\n  "@extension-foundation/core": ${JSON.stringify(coreSpec)}\n  "@test/chain-owner": ${JSON.stringify(project.dependencies["@test/chain-owner"])}\n`)
  await save()
  await pnpm(["install", "--offline", "--no-frozen-lockfile", "--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies"], consumer)
  const installedOwner = await realpath(join(consumer, "node_modules/@test/chain-owner"))
  const digest = await packageContent(installedOwner), closure = await packageClosure(installedOwner, "@test/chain-owner")
  const found = await run(["--input-type=module", "-e", `
    import * as owner from "@test/chain-owner";
    import { isDescribed } from "@extension-foundation/core";
    const item = (value, path) => isDescribed(value) && "id" in value
      ? [{ path, id: value.id, kind: value.kind }] : [];
    const candidates = Object.entries(owner).flatMap(([name, value]) => {
      if (isDescribed(value)) return item(value, [name]);
      if (typeof value !== "object" || value === null || Array.isArray(value)) return [];
      return Object.entries(Object.getOwnPropertyDescriptors(value)).flatMap(([member, descriptor]) =>
        "value" in descriptor ? item(descriptor.value, [name, member]) : []);
    });
    console.log(JSON.stringify(candidates));
  `], consumer)
  const candidates = JSON.parse(found) as { readonly path: readonly string[]; readonly id: string; readonly kind: string }[]
  const projects = await fixtureManifest("projects")
  const operations = projects.opens.operations.map((operation) => ({ ...operation,
    contractReferences: { format: 1 as const, entries: operation.uses.map(({ id }): ManifestContractReference => {
      const matches = candidates.filter((candidate) => candidate.id === id)
      assert.equal(matches.length, 1, `one public owner export for ${id}`)
      const selected = matches[0]!
      const kind = selected.kind
      if (kind !== "operation" && kind !== "capability" && kind !== "state") throw new Error(`unsupported owner kind ${kind}`)
      return { id, kind, package: "@test/chain-owner", version: "1.0.0", entry: "@test/chain-owner",
        path: selected.path, digest, closure }
    }) },
  }))
  project.dependencies["@acme/projects-contract"] = await packedContract(root, { ...projects, opens: { ...projects.opens, operations } })
  project.dependencies["@bob/history-contract"] = await packedContract(root, await readableHistory())
  await save()
  await pnpm(["install", "--offline", "--no-frozen-lockfile", "--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies"], consumer)
  return consumer
}

test("another plugin compiles against generated contracts and describes the same manifest", async () => {
  const root = await mkdtemp(join(tmpdir(), "kit-consumer-"))
  let passed = false
  try {
    const consumer = await prepare(root)
    for (const file of await readdir(join(chain, "rules"))) {
      await writeFile(join(consumer, "rules", file), contracted(await readFile(join(chain, "rules", file), "utf8")))
    }
    await writeFile(join(consumer, "rules", "foreign-state.ts"), FOREIGN_STATE)
    await writeFile(join(consumer, "rules", "typed.ts"), TYPED_CONTRACTS)
    await writeFile(join(consumer, "tsconfig.json"), JSON.stringify({
      compilerOptions: {
        target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024", "DOM"], types: [],
        strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true,
        skipLibCheck: false, noEmit: true, allowImportingTsExtensions: true,
      },
      include: ["rules"],
    }))
    await run([join(consumer, "node_modules", "typescript", "bin", "tsc"), "--project", "tsconfig.json", "--pretty", "false"], consumer)

    await cp(chain, join(consumer, "source"), { recursive: true })
    for (const file of await readdir(join(consumer, "source"), { recursive: true })) {
      if (file.endsWith(".ts")) {
        const path = join(consumer, "source", file)
        await writeFile(path, rewritten(await readFile(path, "utf8")))
      }
    }
    await writeFile(join(consumer, "describe.mjs"), DESCRIBE)
    const [fromContracts, fromSources] = await Promise.all([
      run(["describe.mjs", "./rules"], consumer), run(["describe.mjs", "./source/rules"], consumer),
    ])
    assert.equal(fromContracts, fromSources)
    assert.match(fromContracts, /"range":">=1\.0\.0"/u)
    passed = true
  } finally {
    const retain = process.env["EF_TEST_CONTRACT_ARCHIVES"]
    if (passed && retain !== undefined) {
      await mkdir(retain, { recursive: true })
      for (const [folder, name] of [[join(root, "acme-projects/packed"), "acme-contract.tgz"],
        [join(root, "bob-history/packed"), "bob-contract.tgz"],
        [join(root, "consumer/owner-source/packed"), "app-contract.tgz"]] as const) {
        const [archive] = await readdir(folder)
        assert.ok(archive !== undefined)
        await cp(join(folder, archive), join(retain, name), { errorOnExist: true, force: false })
      }
    }
    await rm(root, { recursive: true, force: true })
  }
})
