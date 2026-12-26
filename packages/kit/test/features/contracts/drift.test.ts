import assert from "node:assert/strict"
import { readFile, rm, truncate, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import test from "node:test"
import { manifestText } from "@extension-foundation/core"
import { useContract } from "../../../src/features/contracts/index.ts"
import { localContractProblems, packArchive } from "../../../src/features/packing/index.ts"
import { fixtureManifest, temporary } from "./support.ts"

const fixture = async () => {
  const folder = await temporary()
  await writeFile(join(folder, "package.json"), "{}\n")
  const source = join(await temporary(), "plugin.tgz")
  const projects = await fixtureManifest("projects")
  const manifest = { ...projects, contributes: [], needs: [], files: [],
    opens: { places: projects.opens.places, items: [], operations: [], events: [] } }
  await writeFile(source, await packArchive({ manifest, files: new Map() }))
  const answer = await useContract({ folder, target: source })
  assert.ok(answer.ok && answer.file !== undefined, JSON.stringify(answer))
  return { folder, source, file: answer.file, input: join(dirname(answer.file), "source.json"), manifest }
}

test("M6 reproduces a managed contract without the original archive and never rewrites drift", async () => {
  const { folder, source, file } = await fixture()
  await rm(source)
  assert.deepEqual(await localContractProblems(folder), [])
  const original = await readFile(file)
  const manifest = await readFile(join(folder, "package.json"))
  await writeFile(file, original.subarray(0, original.length - 1))
  const changed = await readFile(file)
  const problems = await localContractProblems(folder)
  assert.deepEqual(problems.map(({ code }) => code), ["contract-outdated"])
  assert.equal(problems[0]?.at, file)
  assert.match(problems[0]?.message ?? "", /acme\/projects@1\.0\.0/u)
  assert.match(problems[0]?.fix ?? "", /extension-kit use/u)
  assert.deepEqual(await readFile(file), changed)
  assert.deepEqual(await readFile(join(folder, "package.json")), manifest)
})

test("M6 distinguishes missing input, invalid input, identity mismatch and missing archive", async () => {
  for (const scenario of ["input-missing", "input-invalid", "identity", "archive-missing", "archive-unreadable"] as const) {
    const { folder, file, input, manifest } = await fixture()
    if (scenario === "input-missing") await rm(input)
    if (scenario === "input-invalid") await writeFile(input, "{")
    if (scenario === "identity") await writeFile(input, manifestText({ ...manifest, version: "2.0.0" }))
    if (scenario === "archive-missing") await rm(file)
    if (scenario === "archive-unreadable") {
      await truncate(file, 20 * 1024 * 1024 + 1)
    }
    const expected = {
      "input-missing": "contract-input-missing", "input-invalid": "contract-input-unreadable",
      identity: "contract-identity", "archive-missing": "contract-missing", "archive-unreadable": "contract-unreadable",
    }
    assert.deepEqual((await localContractProblems(folder)).map(({ code }) => code), [expected[scenario]], scenario)
  }
})

test("an incomplete sidecar cannot authorize a dependency edit; a missing sidecar can be completed explicitly", async () => {
  const { folder, source, input } = await fixture()
  await writeFile(join(folder, "package.json"), '{"devDependencies":{"@acme/projects-contract":"2.0.0"}}\n')
  const before = await readFile(join(folder, "package.json"))
  await writeFile(input, "{")
  const refused = await useContract({ folder, target: source })
  assert.deepEqual(refused.problems.map(({ code }) => code), ["contract-conflict"])
  assert.deepEqual(await readFile(join(folder, "package.json")), before)
  await rm(input)
  assert.ok((await useContract({ folder, target: source })).ok)
  assert.deepEqual(await localContractProblems(folder), [])
})
