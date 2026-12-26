import assert from "node:assert/strict"
import { mkdir, readFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { checkPlugin, checkWith, packPlugin } from "../../../src/features/authoring/index.ts"
import { codes, openArchive, plugin, read } from "./support.ts"

const passed = { ok: true, complete: true, problems: [], warnings: [] }

for (const universal of [false, true]) {
  test(`a created plugin checks, packs and opens (universal: ${universal})`, async () => {
    const { folder } = await plugin({ universal })
    assert.deepEqual(await checkPlugin({ folder }), passed)
    const out = join(folder, "..", "out")
    await mkdir(out)
    const { file, digest, contract, ...answer } = await packPlugin({ folder, out })
    assert.deepEqual(answer, passed)
    assert.equal(file, join(out, "acme-sample-1.0.0.tgz"))
    // The template opens an operation, so the contract package is written too.
    assert.equal(contract, join(out, "acme-sample-contract-1.0.0.tgz"))
    const opened = await openArchive(file)
    assert.equal(opened.digest, digest)
    assert.deepEqual(opened.manifest.contributes.map(({ id }) => id), ["acme/sample/count-command", "acme/sample/main"])
    assert.deepEqual(opened.files, ["logic/main.js"])
  })
}

test("a path with a space and Cyrillic letters works", async () => {
  const { folder } = await plugin({ name: "мой плагин" })
  assert.deepEqual(await checkPlugin({ folder }), passed)
})

test("pack writes nothing when there are problems", async () => {
  const { folder, write } = await plugin()
  await write("count-up.ts", "export const run: number = 'no'\n")
  const out = join(folder, "..", "out")
  const answer = await packPlugin({ folder, out })
  assert.ok(!answer.ok && answer.file === undefined && answer.digest === undefined)
  await assert.rejects(readFile(join(out, "acme-sample-1.0.0.tgz")))
})

test("a plugin that never ends is stopped", async () => {
  const { folder, write } = await plugin()
  await write("state.ts", `${await read(folder, "state.ts")}while (Math.random() >= 0) {}\n`)
  const started = performance.now()
  const answer = await checkWith({ folder }, { limitMs: 2_000 })
  assert.deepEqual(codes(answer), ["load-failed"], JSON.stringify(answer))
  assert.match(answer.problems[0]?.message ?? "", /2 seconds/u)
  assert.ok(performance.now() - started < 30_000)
})

test("more than a hundred problems are cut and marked incomplete", async () => {
  const { folder, write } = await plugin()
  await write("count-up.ts", Array.from({ length: 150 }, (_, index) => `export const v${index}: number = "${index}"`).join("\n"))
  const answer = await checkPlugin({ folder })
  assert.equal(answer.problems.length, 100)
  assert.equal(answer.complete, false)
})
