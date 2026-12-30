import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises"
import { createServer } from "node:http"
import { join } from "node:path"
import test, { after, before } from "node:test"
import { checkPlugin, createPlugin, packPlugin } from "../../../src/features/authoring/index.ts"
import { useContract } from "../../../src/features/contracts/index.ts"
import { packArchive } from "../../../src/features/packing/index.ts"
import { codes, fixtureManifest, packedCore, packedHost, plugin, temporary, writer } from "./support.ts"

const PACKAGE = "@acme/projects-contract"

let latest = "1.2.0"
// A registry that knows one package.
const registry = createServer((request, response) => {
  const name = decodeURIComponent(request.url?.slice(1) ?? "")
  const version = { name, version: latest, dist: { tarball: "http://127.0.0.1/none.tgz" } }
  const known = name === PACKAGE
  response.writeHead(known ? 200 : 404, { "content-type": "application/json" })
  response.end(JSON.stringify(known ? { name, "dist-tags": { latest }, versions: { [latest]: version } } : { error: "Not found" }))
})
const saved = { registry: process.env["npm_config_registry"], cache: process.env["npm_config_cache"] }
const restore = (name: string, value: string | undefined): void => {
  if (value === undefined) delete process.env[name]
  else process.env[name] = value
}

before(async () => {
  await new Promise<void>((resolve) => registry.listen(0, "127.0.0.1", resolve))
})
after(() => { registry.close() })

const withRegistry = async (body: () => Promise<void>): Promise<void> => {
  const address = registry.address()
  assert.ok(typeof address === "object" && address !== null)
  process.env["npm_config_registry"] = `http://127.0.0.1:${address.port}/`
  process.env["npm_config_cache"] = await temporary()
  try {
    await body()
  } finally {
    restore("npm_config_registry", saved.registry)
    restore("npm_config_cache", saved.cache)
  }
}

const manifestText = async (folder: string): Promise<string> => readFile(join(folder, "package.json"), "utf8")

const bare = async (): Promise<string> => {
  const folder = await temporary()
  await writeFile(join(folder, "package.json"), `${JSON.stringify({ name: "p", version: "1.0.0", devDependencies: { zod: "1.0.0" } }, null, 4)}\n`)
  return folder
}

test("use writes the dependency once, replaces another version and keeps order and indent", async () => {
  const folder = await bare()
  // The nearest lockfile decides the command, so the folder brings its own.
  await writeFile(join(folder, "package-lock.json"), "{}")
  await withRegistry(async () => {
    latest = "1.2.0"
    const first = await useContract({ folder, target: "acme/projects" })
    assert.deepEqual(first, {
      ok: true, complete: true, problems: [], warnings: [], name: PACKAGE, version: "1.2.0",
      next: `npm install\nAfter reviewing the project and its dependencies, run extension-kit describe --trust-project ${PACKAGE}`,
    })
    const written = await manifestText(folder)
    assert.equal(written, `${JSON.stringify({ name: "p", version: "1.0.0", devDependencies: { zod: "1.0.0", [PACKAGE]: "1.2.0" } }, null, 4)}\n`)

    assert.deepEqual(await useContract({ folder, target: "acme/projects" }), first)
    assert.equal(await manifestText(folder), written)

    await writeFile(join(folder, "pnpm-lock.yaml"), "")
    const other = await useContract({ folder, target: "acme/projects@1.3.0" })
    assert.deepEqual(other.replaced, { from: "1.2.0", to: "1.3.0" })
    assert.equal(other.next, `pnpm install\nAfter reviewing the project and its dependencies, run extension-kit describe --trust-project ${PACKAGE}`)

    const unknown = await useContract({ folder, target: "acme/absent" })
    assert.deepEqual(codes(unknown), ["unknown-package"], JSON.stringify(unknown))
    assert.equal(unknown.problems[0]?.at, "@acme/absent-contract")
  })
})

test("use refuses a damaged archive, a plugin that opens nothing and a bad argument", async () => {
  const folder = await bare()
  const before = await manifestText(folder)
  const damaged = join(folder, "damaged.tgz")
  await writeFile(damaged, "not an archive")
  const projects = await fixtureManifest("projects")
  const closed = join(folder, "closed.tgz")
  await writeFile(closed, await packArchive({
    manifest: {
      ...projects, contributes: [], needs: [], state: [], files: [],
      opens: { places: [], items: [], operations: [], events: [] },
    },
    files: new Map(),
  }))
  for (const [target, code] of [[damaged, "bad-archive"], [closed, "nothing-opened"], ["Acme", "bad-shape"],
    [join(folder, "absent.tgz"), "bad-archive"], ["acme/projects@latest", "bad-shape"]] as const) {
    const answer = await useContract({ folder, target })
    assert.deepEqual(codes(answer), [code], JSON.stringify(answer))
    assert.ok((answer.problems[0]?.fix.length ?? 0) > 0)
  }
  assert.equal(await manifestText(folder), before)
  assert.deepEqual((await readdir(folder)).toSorted(), ["closed.tgz", "damaged.tgz", "package.json"])
})

test("a plugin extends the plugin of a local archive after npm install", async () => {
  const produced = await plugin()
  const out = join(produced.folder, "..", "out")
  await mkdir(out)
  const packed = await packPlugin({ trustProject: true, folder: produced.folder, out })
  assert.ok(packed.ok && packed.file !== undefined, JSON.stringify(packed))

  const folder = join(await temporary(), "consumer")
  assert.ok((await createPlugin({ folder, id: "bob/other" })).ok)
  const data = JSON.parse(await manifestText(folder)) as { devDependencies: Record<string, string> }
  const localCore = await packedCore()
  data.devDependencies["@extension-foundation/core"] = localCore
  data.devDependencies["@extension-foundation/host"] = await packedHost()
  // npm applies root overrides to the Host's transitive Core edge as well.
  await writeFile(join(folder, "package.json"), JSON.stringify({ ...data,
    overrides: { "@extension-foundation/core": localCore },
  }, null, 2))

  const used = await useContract({ folder, target: packed.file })
  assert.ok(used.ok, JSON.stringify(used))
  assert.equal(used.file, join(folder, "contracts", "owner-acme", "plugin-sample", "v-1.0.0", "contract.tgz"))
  assert.equal(used.version, "file:contracts/owner-acme/plugin-sample/v-1.0.0/contract.tgz")
  assert.deepEqual((await useContract({ folder, target: packed.file })).replaced, undefined)

  const npmArgs = ["install", "--ignore-scripts", "--no-audit", "--no-fund"]
  const npmOptions = { cwd: folder, timeout: 180_000, maxBuffer: 4 * 1024 * 1024 }
  if (process.platform === "win32") execFileSync("cmd.exe", ["/d", "/s", "/c", "npm", ...npmArgs], npmOptions)
  else execFileSync("npm", npmArgs, npmOptions)

  const { write } = writer(folder)
  const source = await readFile(join(folder, "plugin.ts"), "utf8")
  await write("plugin.ts", `import { countUp as theirs } from "@acme/sample-contract"\n${source.replace(
    "contributes: [", "contributes: [\n    commands.add(\"theirs\", { title: \"Theirs\", run: theirs }),")}`)
  const checked = await checkPlugin({ trustProject: true, folder })
  assert.deepEqual(codes(checked), [], JSON.stringify(checked))

  // Installed imports still work. Only the recorded archive has changed.
  assert.ok(used.file)
  await writeFile(used.file, "different")
  const drift = await checkPlugin({ trustProject: true, folder })
  assert.deepEqual(codes(drift), ["contract-outdated"], JSON.stringify(drift))
  assert.equal(await readFile(used.file, "utf8"), "different")
})

test("an archive whose version is a path writes nothing anywhere", async () => {
  const root = await temporary()
  const folder = join(root, "a", "b", "plugin")
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, "package.json"), "{}\n")
  const archive = join(root, "evil.tgz")
  const projects = await fixtureManifest("projects")
  await writeFile(archive, await packArchive({
    manifest: { ...projects, version: "/../../../../escaped", contributes: [], files: [] }, files: new Map(),
  }))
  const before = (await readdir(root, { recursive: true })).toSorted()
  const answer = await useContract({ folder, target: archive })
  assert.deepEqual(answer.problems.map(({ code }) => code), ["bad-shape"], JSON.stringify(answer))
  assert.equal(await manifestText(folder), "{}\n")
  assert.deepEqual((await readdir(root, { recursive: true })).toSorted(), before)
})

test("use refuses unverified archive owner references before writing files", async () => {
  const folder = await bare()
  const before = await manifestText(folder)
  const base = await fixtureManifest("projects")
  const reference = { id: "app/files.read", kind: "capability" as const, package: "@a3/app", version: "1.0.1",
    entry: "@a3/app/public", path: ["api", "restricted"], digest: `sha256:${"a".repeat(64)}`, closure: [] }
  const operation = { id: `${base.id}/call`, exportName: "call", input: { type: "object" }, output: { type: "object" },
    allow: ["check" as const], uses: [{ id: reference.id }], contractReferences: { format: 1 as const, entries: [reference] } }
  const file = join(folder, "unverified.tgz")
  await writeFile(file, await packArchive({ manifest: { ...base, files: [], contributes: [], needs: [{ id: reference.id, contract: `sha256:${"b".repeat(64)}` }],
    opens: { ...base.opens, operations: [operation] } }, files: new Map() }))
  const answer = await useContract({ folder, target: file })
  assert.deepEqual(codes(answer), ["project-trust-required"], JSON.stringify(answer))
  assert.equal(await manifestText(folder), before)
  assert.deepEqual((await readdir(folder)).toSorted(), ["package.json", "unverified.tgz"])
})
