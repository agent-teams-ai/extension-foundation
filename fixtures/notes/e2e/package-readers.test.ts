import assert from "node:assert/strict"
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { fileURLToPath, pathToFileURL } from "node:url"
import { gzipSync } from "node:zlib"
import { HostError, oneOwner, openHost } from "@extension-foundation/host"
import { createMemoryHistory, createMemorySecrets, createMemoryStorage } from "@extension-foundation/host/testing"
import { packArchive } from "@extension-foundation/kit"
import { createProcessExecutor } from "node-or-bun"
import { createNodeProcessAdapter } from "node-or-bun/node"
import { encode, logic, manifestFor, packageBytes, packageEntries, tarball } from "./package-reader-fixtures.ts"
import type { Entry, PackageParts } from "./package-reader-fixtures.ts"

const executor = createProcessExecutor(createNodeProcessAdapter())
// The package's shipped CLI entry, alongside its resolved public root; no source fallback.
const kitCli = fileURLToPath(new URL("./cli.js", import.meta.resolve("@extension-foundation/kit")))
const useArchive = async (file: string, folder: string, accepted: boolean) => {
  const result = await executor.run({ command: process.execPath, args: [kitCli, "use", file, "--folder", folder, "--json"],
    cwd: folder, strictUtf8: true, timeoutMs: 30_000, maxCaptureBytesTotal: 1_048_576 })
  assert.equal(result.exitCode, accepted ? 0 : 1, result.stderr)
  const value: unknown = JSON.parse(result.stdout)
  assert.ok(typeof value === "object" && value !== null && "ok" in value && typeof value.ok === "boolean")
  assert.ok("problems" in value && Array.isArray(value.problems))
  const codes = value.problems.map((problem: unknown) => {
    assert.ok(typeof problem === "object" && problem !== null && "code" in problem && typeof problem.code === "string")
    return problem.code
  })
  return { ok: value.ok, codes,
    name: "name" in value && typeof value.name === "string" ? value.name : undefined,
    file: "file" in value && typeof value.file === "string" ? value.file : undefined }
}

const opens = { places: [{ id: "acme/projects/tabs", exportName: "projectTabs", kind: "tab" as const, input: {} }],
  items: [], operations: [], events: [] }
const parts = (over: PackageParts = {}): PackageParts => ({ ...over, manifest: { opens, ...over.manifest } })
const base = packageEntries(parts())
const archive = (over: PackageParts = {}): Uint8Array => packageBytes(parts(over))
const extra = (...entries: readonly Entry[]): Uint8Array => archive({ extra: entries })
const many = (count: number): readonly Entry[] => Array.from({ length: count }, (_, index) =>
  ({ path: `package/d${index}`, type: "Directory" as const }))

interface Case {
  readonly name: string
  readonly expected: string
  readonly bytes: () => Uint8Array | Promise<Uint8Array>
}

const corpus = (): readonly Case[] => [
  { name: "minimal", expected: "opened", bytes: () => archive() },
  { name: "Kit pack round-trip", expected: "opened", bytes: () => packArchive({
    manifest: manifestFor({ "logic/main.js": logic }, { opens }), files: new Map([["logic/main.js", logic]]),
  }) },
  { name: "directories, OldFile and empty extras", expected: "opened", bytes: () => extra(
    { path: "package/", type: "Directory" }, { path: "package/assets/", type: "Directory" },
    { path: "package/README.md", type: "OldFile", bytes: encode("read me") }, { path: "package/LICENSE" }) },
  { name: "duplicate manifest", expected: "bad-path", bytes: () => tarball([...base, ...base]) },
  { name: "duplicate empty file", expected: "bad-path", bytes: () => extra(
    { path: "package/README.md" }, { path: "package/README.md" }) },
  ...[["A", "a"], ["A", "a/child"], ["a/child", "A"]].map(([left = "", right = ""]): Case => ({
    name: `${left} aliases ${right}`, expected: "bad-path",
    bytes: () => archive({ files: { [left]: new Uint8Array(), [right]: new Uint8Array() } }),
  })),
  { name: "explicit directory aliases file", expected: "bad-path", bytes: () => extra(
    { path: "package/README.md" }, { path: "package/README.md/", type: "Directory" }) },
  { name: "duplicate root", expected: "bad-path", bytes: () => extra(
    { path: "package", type: "Directory" }, { path: "package/", type: "Directory" }) },
  ...(["SymbolicLink", "Link"] as const).map((type): Case => ({ name: type, expected: "bad-archive",
    bytes: () => extra({ path: "package/link", type }) })),
  ...["../x", "/x", "package/../x", "package/a\\b", "package//x", "package/./x", "outside",
    "package/aux.js", "package/sub/COM1", `package/${"a".repeat(193)}`].map((path): Case => ({
    name: path, expected: "bad-path", bytes: () => extra({ path }),
  })),
  { name: "undeclared file", expected: "unlisted-file", bytes: () => extra({ path: "package/extra.js" }) },
  { name: "missing payload", expected: "digest-mismatch", bytes: () => tarball(base.filter(({ path }) => path !== "package/logic/main.js")) },
  { name: "changed payload", expected: "digest-mismatch", bytes: () => tarball(base.map((entry) =>
    entry.path === "package/logic/main.js" ? { ...entry, bytes: encode("export const run = () => 2\n") } : entry)) },
  { name: "resized payload", expected: "digest-mismatch", bytes: () => {
    const manifest = manifestFor({ "logic/main.js": logic }, { opens })
    return archive({ manifest: { files: manifest.files.map((file) => ({ ...file, size: file.size + 1 })) } })
  } },
  { name: "missing manifest", expected: "bad-manifest", bytes: () => tarball(base.filter(({ path }) => path !== "package/plugin.json")) },
  { name: "noncanonical manifest", expected: "bad-manifest", bytes: () => archive({
    pluginJson: JSON.stringify(manifestFor({ "logic/main.js": logic }, { opens }), null, 2),
  }) },
  { name: "missing package metadata", expected: "bad-archive", bytes: () => tarball(base.filter(({ path }) => path !== "package/package.json")) },
  ...[encode("{"), encode("[]"), new Uint8Array([0xff])].map((bytes, index): Case => ({
    name: `invalid package metadata ${index}`, expected: "bad-archive", bytes: () => tarball([
      ...base.filter(({ path }) => path !== "package/package.json"), { path: "package/package.json", bytes },
    ]),
  })),
  ...["scripts", "dependencies", "optionalDependencies", "peerDependencies", "bundleDependencies", "bundledDependencies", "bin"]
    .map((key): Case => ({ name: `forbidden ${key}`, expected: "package-has-code", bytes: () => archive({ packageJson: { [key]: {} } }) })),
  { name: "name mismatch", expected: "name-mismatch", bytes: () => archive({ packageJson: { name: "@other/plugin" } }) },
  { name: "version mismatch", expected: "version-mismatch", bytes: () => archive({ packageJson: { version: "2.0.0" } }) },
  { name: "entry count boundary", expected: "opened", bytes: () => extra(...many(1997)) },
  { name: "entry count exceeded", expected: "too-large", bytes: () => extra(...many(1998)) },
  { name: "file size boundary", expected: "opened", bytes: () => extra({ path: "package/README.md", bytes: new Uint8Array(10 * 1_048_576) }) },
  { name: "file size exceeded", expected: "too-large", bytes: () => extra({ path: "package/README.md", bytes: new Uint8Array(10 * 1_048_576 + 1) }) },
  { name: "aggregate bytes exceeded", expected: "too-large", bytes: () => archive({ files: Object.fromEntries(
    Array.from({ length: 6 }, (_, index) => [`assets/${index}`, new Uint8Array(9 * 1_048_576)])) }) },
  { name: "packed bytes exceeded", expected: "too-large", bytes: () => new Uint8Array(20 * 1_048_576 + 1) },
  { name: "decompression bound", expected: "too-large", bytes: () => gzipSync(new Uint8Array(60 * 1_048_576)) },
]

test("Host and Kit agree on one archive corpus and refusal leaves the consumer unchanged", async () => {
  const root = await mkdtemp(join(tmpdir(), "ef-package-readers-"))
  const host = await openHost({
    storage: createMemoryStorage(), rights: oneOwner("package-corpus"),
    history: createMemoryHistory(), secrets: createMemorySecrets(),
    files: { put: async () => assert.fail("preview must not write plugin files"),
      read: async () => assert.fail("preview must not read plugin resources"), load: async () => assert.fail("preview must not load plugin code"), remove: async () => assert.fail("preview must not remove files") },
    capabilities: { list: () => [], run: async () => assert.fail("preview must not invoke capabilities") } })
  try {
    const area = await host.area("package-corpus")
    for (const [index, entry] of corpus().entries()) {
      const file = join(root, "plugin.tgz")
      const folder = join(root, `consumer-${index}`)
      await mkdir(folder)
      const description = '{"name":"test-consumer","version":"1.0.0"}\n'
      await writeFile(join(folder, "package.json"), description)
      await writeFile(file, await entry.bytes())
      let outcome = "opened"
      try { await area.preview(pathToFileURL(file).href, { kind: "person", id: "package-corpus" }) }
      catch (error) { assert.ok(error instanceof HostError); outcome = error.code }
      assert.equal(outcome, entry.expected, entry.name)
      const used = await useArchive(file, folder, entry.expected === "opened")
      assert.equal(used.ok, entry.expected === "opened", `${entry.name}: ${JSON.stringify(used)}`)
      if (entry.expected !== "opened") {
        assert.deepEqual(used.codes, ["bad-archive"], entry.name)
        assert.equal(await readFile(join(folder, "package.json"), "utf8"), description, entry.name)
        assert.deepEqual(await readdir(folder), ["package.json"], entry.name)
      } else {
        assert.equal(used.name, "@acme/projects-contract", entry.name)
        assert.ok(used.file !== undefined, entry.name)
        assert.ok((await readFile(used.file)).length > 0, entry.name)
      }
    }
  } finally {
    try { await host.close() } finally { await rm(root, { recursive: true, force: true }) }
  }
})
