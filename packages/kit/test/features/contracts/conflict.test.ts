import assert from "node:assert/strict"
import { chmod, mkdir, readFile, readdir, rm, stat, symlink, utimes, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import test from "node:test"
import { useContract } from "../../../src/features/contracts/index.ts"
import { packArchive } from "../../../src/features/packing/index.ts"
import { codes, fixtureManifest, temporary } from "./support.ts"

const consumer = async (): Promise<string> => {
  const folder = await temporary()
  await writeFile(join(folder, "package.json"), '{"name":"consumer","devDependencies":{}}\n')
  return folder
}

const archive = async (id: string, exportName = "tabs", version = "1.0.0"): Promise<string> => {
  const projects = await fixtureManifest("projects")
  const file = join(await temporary(), "plugin.tgz")
  await writeFile(file, await packArchive({
    manifest: {
      ...projects, id, version, contributes: [], needs: [], files: [],
      opens: {
        places: projects.opens.places.map((place) => ({ ...place, id: `${id}/tabs`, exportName })),
        items: [], operations: [], events: [],
      },
    }, files: new Map(),
  }))
  return file
}

test("two IDs with the former dash collision coexist and repeat without rewriting either file", async () => {
  const folder = await consumer()
  const target = await archive("acme-p/test")
  const first = await useContract({ folder, target })
  assert.ok(first.ok && first.file !== undefined, JSON.stringify(first))
  assert.equal(first.file, join(folder, "contracts", "owner-acme-p", "plugin-test", "v-1.0.0", "contract.tgz"))
  const contract = await readFile(first.file)
  const past = new Date("2000-01-01T00:00:00Z")
  await utimes(first.file, past, past)
  await utimes(join(folder, "package.json"), past, past)
  assert.deepEqual(await useContract({ folder, target }), first)
  assert.equal((await stat(first.file)).mtimeMs, past.getTime())
  assert.equal((await stat(join(folder, "package.json"))).mtimeMs, past.getTime())
  const second = await useContract({ folder, target: await archive("acme/p-test") })
  assert.ok(second.ok && second.file !== undefined, JSON.stringify(second))
  assert.notEqual(second.file, first.file)
  assert.deepEqual(await readFile(first.file), contract)
  const data: unknown = JSON.parse(await readFile(join(folder, "package.json"), "utf8"))
  assert.deepEqual(data, { name: "consumer", devDependencies: {
    "@acme-p/test-contract": "file:contracts/owner-acme-p/plugin-test/v-1.0.0/contract.tgz",
    "@acme/p-test-contract": "file:contracts/owner-acme/plugin-p-test/v-1.0.0/contract.tgz",
  } })
})

test("different bytes at one identity cannot replace a contract or dependency", async () => {
  const folder = await consumer()
  const first = await useContract({ folder, target: await archive("acme/test") })
  assert.ok(first.ok && first.file !== undefined, JSON.stringify(first))
  const contract = await readFile(first.file)
  await writeFile(join(folder, "package.json"), '{"devDependencies":{"@acme/test-contract":"2.0.0"}}\n')
  const before = await readFile(join(folder, "package.json"))
  const answer = await useContract({ folder, target: await archive("acme/test", "otherTabs") })
  assert.deepEqual(codes(answer), ["contract-conflict"], JSON.stringify(answer))
  assert.deepEqual(await readFile(first.file), contract)
  assert.deepEqual(await readFile(join(folder, "package.json")), before)
})

test("concurrent edits keep both dependencies or report a retryable conflict", async () => {
  const folder = await consumer()
  const answers = await Promise.all(["acme/first@1.0.0", "acme/second@1.0.0"].map((target) => useContract({ folder, target })))
  for (const answer of answers) assert.ok(answer.ok || codes(answer).join() === "manifest-conflict", JSON.stringify(answer))
  for (const target of ["acme/first@1.0.0", "acme/second@1.0.0"]) assert.ok((await useContract({ folder, target })).ok)
  const data: unknown = JSON.parse(await readFile(join(folder, "package.json"), "utf8"))
  assert.deepEqual(data, { name: "consumer", devDependencies: { "@acme/first-contract": "1.0.0", "@acme/second-contract": "1.0.0" } })
  assert.deepEqual(await readdir(folder), ["package.json"])
})

test("private scratch preserves foreign package.json.kit and dependencies sections", async () => {
  const folder = await consumer()
  await writeFile(join(folder, "package.json"), '{\r\n    "dependencies": {"@acme/test-contract": "1.0.0"},\r\n    "other": true\r\n}\r\n')
  const scratch = join(folder, "package.json.kit")
  await writeFile(scratch, "another writer's unfinished manifest")
  assert.ok((await useContract({ folder, target: "acme/test@2.0.0" })).ok)
  assert.equal(await readFile(scratch, "utf8"), "another writer's unfinished manifest")
  assert.equal(await readFile(join(folder, "package.json"), "utf8"), '{\r\n    "dependencies": {\r\n        "@acme/test-contract": "2.0.0"\r\n    },\r\n    "other": true\r\n}\r\n')
})

test("replacing a private manifest does not broaden its permissions", { skip: process.platform === "win32" }, async () => {
  const folder = await consumer()
  const manifest = join(folder, "package.json")
  await chmod(manifest, 0o600)
  assert.ok((await useContract({ folder, target: "acme/test@1.0.0" })).ok)
  assert.equal((await stat(manifest)).mode & 0o777, 0o600)
})

test("an interrupted manifest edit leaves complete files that an identical retry can adopt", async () => {
  const folder = await consumer()
  const target = await archive("acme/test")
  const lock = join(folder, ".kit-manifest-lock")
  await mkdir(lock)
  const answer = await useContract({ folder, target })
  assert.deepEqual(codes(answer), ["manifest-conflict"])
  assert.equal(await readFile(join(folder, "package.json"), "utf8"), '{"name":"consumer","devDependencies":{}}\n')
  await rm(lock, { recursive: true })
  const recovered = await useContract({ folder, target })
  assert.ok(recovered.ok && recovered.file !== undefined, JSON.stringify(recovered))
  assert.deepEqual((await readdir(dirname(recovered.file))).toSorted(), ["contract.tgz", "source.json"])
})

test("an output directory link cannot redirect a local contract outside the selected project", async () => {
  const folder = await consumer()
  const outside = await temporary()
  await symlink(outside, join(folder, "contracts"), "junction")
  const answer = await useContract({ folder, target: await archive("acme/test") })
  assert.deepEqual(codes(answer), ["contract-conflict"], JSON.stringify(answer))
  assert.deepEqual(await readdir(outside), [])
  assert.equal(await readFile(join(folder, "package.json"), "utf8"), '{"name":"consumer","devDependencies":{}}\n')
})
