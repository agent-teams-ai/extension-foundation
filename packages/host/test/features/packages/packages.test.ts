import assert from "node:assert/strict"
import { mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { gzipSync } from "node:zlib"
import { Effect } from "effect"
import {
  encode, fixed, logic, manifestFor, manifestText, outcome, packageBytes, packageEntries, sha256, tarball,
  withPackages, writeArchive,
} from "./support.ts"
import type { Entry, PackageParts } from "./support.ts"

const MB = 1024 * 1024
const openBytes = (bytes: Uint8Array): Promise<string> => outcome("fixed:x", [fixed(bytes)])
const refused = (parts: PackageParts): Promise<string> => openBytes(packageBytes(parts))
const extra = (...entries: readonly Entry[]): Promise<string> => refused({ extra: entries })

test("a good file package is read into memory with its digest and only the manifest files", async () => {
  const source = await writeArchive(packageBytes({
    extra: [{ path: "package/README.md", bytes: encode("read me") }, { path: "package/views", type: "Directory" }],
  }))
  const opened = await withPackages((packages) => packages.open(source, new AbortController().signal))
  assert.equal(opened.digest, `sha256:${sha256(manifestText(manifestFor({ "logic/main.js": logic })))}`)
  assert.equal(opened.manifest.id, "acme/projects")
  assert.deepEqual([...opened.files.keys()], ["logic/main.js"])
  assert.deepEqual(Buffer.from(opened.files.get("logic/main.js") ?? []), Buffer.from(logic))
})

test("a changed byte of a file is digest-mismatch, as are a missing file and a wrong size", async () => {
  const entries = packageEntries()
  const changed = entries.map((entry) =>
    entry.path === "package/logic/main.js" ? { ...entry, bytes: encode("export const run = () => 2\n") } : entry)
  assert.equal(await openBytes(tarball(changed)), "digest-mismatch")
  assert.equal(await openBytes(tarball(entries.filter((entry) => entry.path !== "package/logic/main.js"))),
    "digest-mismatch")
  const sized = manifestFor({ "logic/main.js": logic })
  const wrong = { ...sized, files: sized.files.map((file) => ({ ...file, size: file.size + 1 })) }
  assert.equal(await refused({ pluginJson: manifestText(wrong) }), "digest-mismatch")
})

test("hostile paths and entry types are refused", async () => {
  for (const path of ["../x", "/x", "package/../x", "package/a\\b", "package//x", "package/./x", "x", "package/a b",
    "package/aux.js", "package/sub/COM1", "package/lpt9.tar.gz", `package/${"a".repeat(201)}`]) {
    assert.equal(await extra({ path, bytes: logic }), "bad-path", path)
  }
  assert.equal(await extra({ path: "package/A.js", bytes: logic }, { path: "package/a.js", bytes: logic }), "bad-path")
  // A name cannot be a file and a folder of another file, whatever comes first.
  for (const [first, second] of [["a", "a/b"], ["a/b", "a"], ["A", "a/b"], ["x/Y/z", "x/y"]]) {
    const both = [first, second].map((name) => ({ path: `package/${name}`, bytes: logic }))
    assert.equal(await extra(...both), "bad-path", `${first} and ${second}`)
  }
  assert.equal(await extra({ path: "package/link", type: "SymbolicLink" }), "bad-archive")
  assert.equal(await extra({ path: "package/../up", type: "Directory" }), "bad-path")
})

test("an archive that is not a gzipped tar is bad-archive", async () => {
  assert.equal(await openBytes(encode("not an archive")), "bad-archive")
  assert.equal(await openBytes(gzipSync(encode("not a tar".repeat(200)))), "bad-archive")
  assert.equal(await openBytes(gzipSync(gzipSync(encode("nested")))), "bad-archive")
  assert.equal(await openBytes(packageBytes().subarray(0, 100)), "bad-archive")
})

test("files beyond the manifest, a missing plugin.json and a non canonical manifest are refused", async () => {
  assert.equal(await extra({ path: "package/extra.js", bytes: logic }), "unlisted-file")
  assert.equal(await openBytes(tarball(packageEntries().filter((entry) => entry.path !== "package/plugin.json"))),
    "bad-manifest")
  const manifest = manifestFor({ "logic/main.js": logic })
  assert.equal(await refused({ pluginJson: JSON.stringify(manifest, null, 2) }), "bad-manifest")
  assert.equal(await refused({ pluginJson: "{}" }), "bad-manifest")
})

test("a refused manifest carries the problems of readManifest", async () => {
  const bytes = packageBytes({ pluginJson: "{\"format\":2}" })
  const problem = await withPackages((packages) => packages.open("fixed:x", new AbortController().signal).pipe(
    Effect.flip), [fixed(bytes)])
  assert.equal(problem.code, "bad-manifest")
  assert.equal(problem.problems?.at(0)?.code, "unsupported-format")
})

test("package.json may not run code and must name the plugin", async () => {
  for (const key of ["scripts", "dependencies", "optionalDependencies", "peerDependencies", "bundleDependencies",
    "bundledDependencies", "bin"]) {
    assert.equal(await refused({ packageJson: { [key]: {} } }), "package-has-code", key)
  }
  assert.equal(await refused({ packageJson: { version: "1.0.1" } }), "version-mismatch")
  assert.equal(await refused({ packageJson: { name: "@evil/projects" } }), "name-mismatch")
  assert.equal(await openBytes(tarball(packageEntries().filter((entry) => entry.path !== "package/package.json"))),
    "bad-archive")
})

const many = (count: number): readonly Entry[] =>
  Array.from({ length: count }, (_, index) => ({ path: `package/d${index}`, type: "Directory" as const }))

test("entries, sizes and the archive are limited", async () => {
  // package.json, plugin.json and main.js are three of the entries.
  assert.equal(await extra(...many(1997)), "opened")
  assert.equal(await extra(...many(1998)), "too-large")
  assert.equal(await extra({ path: "package/big", bytes: new Uint8Array(10 * MB + 1) }), "too-large")
  // 50 MB in all, counted over every file, one of them exactly 10 MB; then one byte more.
  const sized = (last: number): PackageParts => ({
    files: {
      ...Object.fromEntries(Array.from({ length: 4 }, (_, index) => [`assets/a${index}`, new Uint8Array(10 * MB)])),
      "assets/rest": new Uint8Array(last),
    },
  })
  const taken = packageEntries(sized(10 * MB - 1000)).reduce((sum, entry) => sum + (entry.bytes?.length ?? 0), 0)
  const rest = 10 * MB - 1000 + 50 * MB - taken
  assert.equal(await refused(sized(rest)), "opened")
  assert.equal(await refused(sized(rest + 1)), "too-large")
  assert.equal(await openBytes(new Uint8Array(20 * MB + 1)), "too-large")
})

test("a compression bomb is refused while it is unpacked", async () => {
  assert.equal(await openBytes(gzipSync(new Uint8Array(200 * MB))), "too-large")
})

// Other test runs write to the system temporary folder at any moment, so this process gets one of its own.
const temporaryVariables = ["TMPDIR", "TEMP", "TMP"]

async function withOwnTemporaryFolder(body: (folder: string) => Promise<void>): Promise<void> {
  const folder = await mkdtemp(join(tmpdir(), "ef-packages-temporary-"))
  const previous = temporaryVariables.map((name) => [name, process.env[name]] as const)
  for (const name of temporaryVariables) process.env[name] = folder
  try {
    await body(folder)
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
    await rm(folder, { recursive: true, force: true })
  }
}

test("the source is chosen by the prefix and nothing is written to disk", async () => {
  assert.equal(await outcome("oci:ghcr.io/x"), "unknown-source")
  assert.equal(await outcome("no-prefix"), "unknown-source")
  assert.equal(await outcome("file:///no/such/archive.tgz"), "not-found")
  const source = await writeArchive(packageBytes({ extra: [{ path: "package/../x", bytes: logic }] }))
  const folder = dirname(fileURLToPath(source))
  await withOwnTemporaryFolder(async (temporary) => {
    assert.equal(await outcome(source), "bad-path")
    assert.deepEqual(await readdir(folder), ["plugin.tgz"])
    assert.deepEqual(await readdir(temporary), [])
  })
})
