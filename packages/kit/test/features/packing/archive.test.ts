import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdtemp, mkdir, readFile, utimes, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import test from "node:test"
import { gunzipSync } from "node:zlib"
import { canonicalJson, packageDigest } from "@extension-foundation/core"
import type { Json, Manifest } from "@extension-foundation/core"
import { Parser } from "tar"
import { packArchive } from "../../../src/features/packing/index.ts"

const sha256 = (data: string | Uint8Array): string => createHash("sha256").update(data).digest("hex")

const deep = `assets/${"d".repeat(120)}/${"f".repeat(60)}.txt`
const sources = { "logic/main.js": "export const run = () => 1\n", "assets/b.txt": "b", "assets/A.txt": "A", [deep]: "long" }

const manifestFor = (files: ReadonlyMap<string, Uint8Array>): Manifest => ({
  format: 1, id: "acme/projects", version: "1.2.0", title: "Projects", builtWith: "0.2.0",
  contributes: [], needs: [], opens: { places: [], items: [], operations: [], events: [] },
  requires: [], state: [], settings: [], environment: [],
  files: [...files].map(([path, bytes]) => ({ path, digest: `sha256:${sha256(bytes)}`, size: bytes.length, purpose: "logic" as const })),
})

/** Writes the sources into a new folder with their own modification times and reads them back. */
const readSources = async (modified: Date): Promise<ReadonlyMap<string, Uint8Array>> => {
  const folder = await mkdtemp(join(tmpdir(), "pack-"))
  const files = new Map<string, Uint8Array>()
  for (const [path, text] of Object.entries(sources)) {
    const target = join(folder, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, text)
    await utimes(target, modified, modified)
    files.set(path, await readFile(target))
  }
  return files
}

interface Read { readonly path: string; readonly mode: number; readonly uid: number; readonly gid: number; readonly mtime: number; readonly text: string }

const unpacked = (archive: Uint8Array): readonly Read[] => {
  const parser = new Parser({ strict: true })
  parser.push(gunzipSync(archive))
  parser.end()
  const entries: (Read & { chunks: Uint8Array[] })[] = []
  for (let event = parser.next(); event !== undefined && event.type !== "end"; event = parser.next()) {
    if (event.type === "entry") {
      const { path, mode, uid, gid, mtime } = event.entry
      entries.push({ path, mode: mode ?? 0, uid: uid ?? -1, gid: gid ?? -1, mtime: mtime?.getTime() ?? -1, text: "", chunks: [] })
    } else if (event.type === "body") {
      entries.at(-1)?.chunks.push(event.data.slice())
    }
  }
  return entries.map(({ chunks, ...entry }) => ({ ...entry, text: Buffer.concat(chunks).toString() }))
}

test("the same sources packed from two folders give the same archive and digest", async () => {
  const first = await readSources(new Date("2020-01-01"))
  const second = await readSources(new Date("2026-01-01"))
  const manifest = manifestFor(first)
  const reordered = new Map([...second].toReversed())
  const [left, right] = await Promise.all([
    packArchive({ manifest, files: first }), packArchive({ manifest, files: reordered }),
  ])
  assert.deepEqual(left, right)
  assert.equal(packageDigest(manifest, sha256), `sha256:${sha256(unpacked(left).find((entry) => entry.path === "package/plugin.json")?.text ?? "")}`)
})

test("an archive holds the manifest, package.json and the files, sorted, without owners or times", async () => {
  const files = await readSources(new Date("2026-01-01"))
  const manifest = manifestFor(files)
  const entries = unpacked(await packArchive({ manifest, files, readme: "read me", license: "MIT" }))
  const data: Json = JSON.parse(JSON.stringify(manifest))
  assert.deepEqual(entries.map((entry) => entry.path), [
    "package/LICENSE", "package/README.md", "package/assets/A.txt", "package/assets/b.txt",
    `package/${deep}`, "package/logic/main.js", "package/package.json", "package/plugin.json",
  ])
  for (const { mode, uid, gid, mtime } of entries) {
    assert.deepEqual([mode, uid, gid, mtime], [0o644, 0, 0, 0])
  }
  const text = (path: string): string | undefined => entries.find((entry) => entry.path === path)?.text
  assert.equal(text("package/plugin.json"), canonicalJson(data))
  assert.deepEqual(JSON.parse(text("package/package.json") ?? ""), { name: "@acme/projects", version: "1.2.0" })
  assert.equal(text(`package/${deep}`), "long")
})
