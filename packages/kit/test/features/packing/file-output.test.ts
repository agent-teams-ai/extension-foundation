import assert from "node:assert/strict"
import { mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test, { after } from "node:test"
import { artifactDirectory, OutputConflict, outputDirectory, publishFile } from "../../../src/features/packing/index.ts"

const roots: string[] = []
after(() => Promise.all(roots.map((root) => rm(root, { recursive: true, force: true }))))
const temporary = async (): Promise<string> => {
  const folder = await mkdtemp(join(tmpdir(), "kit-publication-"))
  roots.push(folder)
  return folder
}

test("artifact paths preserve ID segments, device names and case-distinct versions", () => {
  const directories = [
    artifactDirectory("acme-p/test", "1.0.0"), artifactDirectory("acme/p-test", "1.0.0"),
    artifactDirectory("aux/con", "1.0.0-A"), artifactDirectory("aux/con", "1.0.0-a"),
    artifactDirectory("aux/con", "1.0.0+a"),
  ]
  assert.equal(directories[0], "owner-acme-p/plugin-test/v-1.0.0")
  assert.equal(directories[1], "owner-acme/plugin-p-test/v-1.0.0")
  assert.equal(new Set(directories.map((path) => path.toLowerCase())).size, directories.length)
  assert.throws(() => artifactDirectory("acme/test", "../../outside"))
})

test("cancelling a pending publication does not link the artifact or leave a staging directory", async () => {
  const folder = await temporary()
  const controller = new AbortController()
  const pending = publishFile(join(folder, "plugin.tgz"), Buffer.from("plugin"), controller.signal)
  controller.abort()
  await assert.rejects(pending, { name: "AbortError" })
  assert.deepEqual(await readdir(folder), [])
})

test("concurrent publishers expose one complete winner and never replace different bytes", async () => {
  const folder = await temporary()
  const file = join(folder, "contract.tgz")
  const first = Buffer.alloc(512 * 1024, 0x61)
  const second = Buffer.alloc(512 * 1024, 0x62)
  const results = await Promise.allSettled([publishFile(file, first), publishFile(file, second)])
  assert.equal(results.filter(({ status }) => status === "fulfilled").length, 1)
  const refused = results.find((result) => result.status === "rejected")
  assert.ok(refused?.status === "rejected" && refused.reason instanceof OutputConflict)
  const winner = await readFile(file)
  assert.ok(winner.equals(first) || winner.equals(second))
  await publishFile(file, winner)
  assert.deepEqual(await readFile(file), winner)
  assert.deepEqual(await readdir(folder), ["contract.tgz"])
})

test("publish refuses a symlink and does not restore another run's package metadata", async () => {
  const folder = await temporary()
  const outside = join(await temporary(), "outside")
  await writeFile(outside, "keep")
  await writeFile(join(folder, "package.json"), '{"type":"commonjs"}')
  await symlink(outside, join(folder, "contract.tgz"))
  await assert.rejects(publishFile(join(folder, "contract.tgz"), Buffer.from("keep")), OutputConflict)
  assert.equal(await readFile(outside, "utf8"), "keep")
  assert.equal(await readFile(join(folder, "package.json"), "utf8"), '{"type":"commonjs"}')
  await assert.rejects(outputDirectory(folder, "../escape"), OutputConflict)
})
