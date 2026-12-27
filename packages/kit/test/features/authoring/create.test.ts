import assert from "node:assert/strict"
import { readdir, readFile, stat, writeFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { createPlugin } from "../../../src/features/authoring/index.ts"
import { codes, read, temporary } from "./support.ts"

const files = async (folder: string): Promise<readonly string[]> =>
  (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1).replaceAll("\\", "/"))
    .toSorted()

const flat = ["README.md", "contract.ts", "count-up.ts", "needs.ts", "package.json", "plugin.ts", "state.ts", "tsconfig.json"]

test("create writes the files of a plugin and leaves nothing beside them", async () => {
  const root = await temporary()
  const folder = join(root, "projects")
  const answer = await createPlugin({ folder, id: "acme/projects" })
  assert.deepEqual(answer, { ok: true, complete: true, problems: [], warnings: [] })
  assert.deepEqual(await files(folder), flat)
  assert.deepEqual(await readdir(root), ["projects"])
})

test("a place adds a view and the universal form the folders of logic, views and connect", async () => {
  const root = await temporary()
  const placed = join(root, "placed")
  assert.ok((await createPlugin({ folder: placed, id: "acme/projects", place: "@acme/tabs-contract#projectTabs" })).ok)
  assert.ok((await files(placed)).includes("view.tsx"))
  assert.match(await read(placed, "plugin.ts"), /import \{ projectTabs \} from "@acme\/tabs-contract"/u)
  const universal = join(root, "universal")
  assert.ok((await createPlugin({ folder: universal, id: "acme/projects", universal: true })).ok)
  const written = await files(universal)
  for (const path of ["logic/contract.ts", "logic/count-up.ts", "connect/README.md", "contract.ts", "state.ts"]) {
    assert.ok(written.includes(path), path)
  }
  assert.ok(!written.includes("views/view.tsx"))
})

test("a folder that is not empty is left as it is", async () => {
  const folder = await temporary()
  await writeFile(join(folder, "mine.txt"), "mine")
  const answer = await createPlugin({ folder, id: "acme/projects" })
  assert.deepEqual(codes(answer), ["folder-not-empty"])
  assert.deepEqual(await readdir(folder), ["mine.txt"])
  assert.equal(await read(folder, "mine.txt"), "mine")
})

test("an ID that is not a plugin ID is refused", async () => {
  const folder = join(await temporary(), "plugin")
  assert.deepEqual(codes(await createPlugin({ folder, id: "acme" })), ["bad-shape"])
  assert.deepEqual(codes(await createPlugin({ folder, id: "host/projects" })), ["reserved-name"])
  await assert.rejects(readdir(folder))
})

test("the templates name the versions of the workspace", async () => {
  const folder = join(await temporary(), "plugin")
  await createPlugin({ folder, id: "acme/projects", place: "@acme/tabs-contract#projectTabs" })
  const written = JSON.parse(await read(folder, "package.json")) as { devDependencies: Record<string, string> }
  const root = fileURLToPath(new URL("../../../../../", import.meta.url))
  const catalog = await readFile(join(root, "pnpm-workspace.yaml"), "utf8")
  const coreVersion = (JSON.parse(await read(join(root, "packages/core"), "package.json")) as { version: string }).version
  for (const [name, version] of Object.entries(written.devDependencies)) {
    if (name === "@extension-foundation/core") assert.equal(version, coreVersion)
    else if (name === "@extension-foundation/host") {
      const host = JSON.parse(await read(join(root, "packages/host"), "package.json")) as { version: string }
      assert.equal(version, host.version)
      assert.equal(version.split(".").slice(0, 2).join("."), coreVersion.split(".").slice(0, 2).join("."))
    }
    else assert.match(catalog, new RegExp(`^  "?${name}"?: ${version.replaceAll(".", "\\.")}$`, "mu"), name)
  }
})

test("an empty folder is filled and not replaced: it may be the current one", async () => {
  const folder = await temporary()
  const before = await stat(folder)
  assert.ok((await createPlugin({ folder, id: "acme/projects" })).ok)
  assert.equal((await stat(folder)).ino, before.ino)
  assert.deepEqual(await files(folder), flat)
})
