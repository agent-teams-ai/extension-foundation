import assert from "node:assert/strict"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { readManifest } from "@extension-foundation/core"
import { generateContract } from "../../../src/features/packing/index.ts"
import { checkPlugin, describeInSandbox, packPlugin, readProject } from "../../../src/features/authoring/index.ts"
import { codes, openArchive, plugin, projectsWithOwner, read } from "./support.ts"

const passed = { ok: true, complete: true, problems: [], warnings: [] }

for (const universal of [false, true]) {
  test(`a created plugin checks, packs and opens (universal: ${universal})`, async () => {
    const { folder } = await plugin({ universal })
    assert.deepEqual(await checkPlugin({ trustProject: true, folder }), passed)
    const out = join(folder, "..", "out")
    await mkdir(out)
    const { file, digest, contract, ...answer } = await packPlugin({ trustProject: true, folder, out })
    assert.deepEqual(answer, passed)
    assert.equal(file, join(out, "owner-acme", "plugin-sample", "v-1.0.0", "plugin.tgz"))
    // The template opens an operation, so the contract package is written too.
    assert.equal(contract, join(out, "owner-acme", "plugin-sample", "v-1.0.0", "contract.tgz"))
    const opened = await openArchive(file)
    assert.equal(opened.digest, digest)
    assert.deepEqual(opened.manifest.contributes.map(({ id }) => id), ["acme/sample/count-command", "acme/sample/main"])
    assert.deepEqual(opened.files, ["logic/main.js"])
  })
}

test("a path with a space and Cyrillic letters works", async () => {
  const { folder } = await plugin({ name: "мой плагин" })
  assert.deepEqual(await checkPlugin({ trustProject: true, folder }), passed)
})

test("pack writes nothing when there are problems", async () => {
  const { folder, write } = await plugin()
  await write("count-up.ts", "export const run: number = 'no'\n")
  const out = join(folder, "..", "out")
  const answer = await packPlugin({ trustProject: true, folder, out })
  assert.ok(!answer.ok && answer.file === undefined && answer.digest === undefined)
  await assert.rejects(readFile(join(out, "owner-acme", "plugin-sample", "v-1.0.0", "plugin.tgz")))
})

test("a plugin that never ends is stopped", async () => {
  const { folder, write } = await plugin()
  await write("state.ts", `${await read(folder, "state.ts")}while (Math.random() >= 0) {}\n`)
  const project = await readProject(folder)
  // Only the import gets the short limit: the compiler alone may need longer on a slow machine.
  const started = performance.now()
  const result = await describeInSandbox({ trustProject: true, folder, project, limitMs: 2_000 })
  assert.ok("problems" in result, JSON.stringify(result))
  assert.deepEqual(result.problems.map(({ code }) => code), ["load-failed"], JSON.stringify(result))
  assert.match(result.problems[0]?.message ?? "", /2 seconds/u)
  assert.ok(performance.now() - started < 30_000)
})

test("more than a hundred problems are cut and marked incomplete", async () => {
  const { folder, write } = await plugin()
  await write("count-up.ts", Array.from({ length: 150 }, (_, index) => `export const v${index}: number = "${index}"`).join("\n"))
  const answer = await checkPlugin({ trustProject: true, folder })
  assert.equal(answer.problems.length, 100)
  assert.equal(answer.complete, false)
})

/** The contract package of the `projects` plugin of the chain, installed beside the other packages. */
const projectsContract = async (folder: string): Promise<void> => {
  const fixture = new URL("../../../../core/test/features/manifest/projects.manifest.json", import.meta.url)
  const reading = readManifest(await readFile(fixture))
  assert.ok(reading.ok)
  const target = join(folder, "node_modules", "@acme", "projects-contract")
  await mkdir(target, { recursive: true })
  const manifestWithOwner = await projectsWithOwner(folder, reading.manifest)
  for (const [path, bytes] of generateContract(manifestWithOwner)) await writeFile(join(target, path), bytes)
  const manifest = JSON.parse(await read(folder, "package.json")) as { devDependencies: Record<string, string> }
  manifest.devDependencies["@acme/projects-contract"] = reading.manifest.version
  await writeFile(join(folder, "package.json"), JSON.stringify(manifest))
}

for (const universal of [false, true]) {
  test(`a plugin with a view on a place checks and packs (universal: ${universal})`, async () => {
    const { folder } = await plugin({ universal, place: "@acme/projects-contract#projectTabs" })
    await projectsContract(folder)
    assert.deepEqual(await checkPlugin({ trustProject: true, folder }), passed)
    const out = join(folder, "..", "out")
    const { file = "", ok } = await packPlugin({ trustProject: true, folder, out })
    assert.ok(ok)
    const opened = await openArchive(file)
    assert.deepEqual(opened.files, ["logic/main.js", "views/view.1.shared.js", "views/view.1.web.js"])
  })
}
