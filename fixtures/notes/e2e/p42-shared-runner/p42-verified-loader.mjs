/** TEST-only, Node builtins only. The supervisor owns a private single-writer
 * snapshot; this does not protect against a hostile process of the same UID. */
import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { open, realpath, stat } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join } from 'node:path'
import { pathToFileURL } from 'node:url'
const bad = () => new Error('p43-loader-unavailable')
const hash = value => createHash('sha256').update(value).digest('hex')
const roster = Object.freeze({
  'p42-runner.ts': 'de19de3710fd9b634746ee6492b457d939dbae20b2ca1d2ea3b507d4a53d1bc1',
  'p42-server.ts': 'dacfce0817ac9eb30ee2293594c1e355acb958e1490d1fb38b18cb44e0d6c6d2',
  'attachment.ts': '8862213cefd1f3bb1c90fd8179e8b9dc89e834ed17590c4d49a49f526beca41d',
  'child-asset.ts': 'd600aa31ec39b8015bc11e3b20e30c1e435de618b4e9ea22c9a6daad1ed32d7c',
  'diagnostics.ts': 'dd69913abf8b42df6e8ebdd7651dcae78409e09675c0461879756e7dcb89aaeb',
  'carol-projection.ts': 'aaa91c3be2ba51f9e00c4e76ede0276d8308cc392c53d5782c4f73c00eab1d0d',
  'p42-custody.ts': '2287afb33dc8703e4b6ef9be2dc4fb9c31ce7aa7f6a14cbcda356489e7050301',
})
/** Read a bounded, pinned file without following its final symlink. */
export async function readPinned(path, expected, maximum) {
  if (typeof path !== 'string' || !isAbsolute(path) || typeof expected !== 'string' || !/^[a-f0-9]{64}$/u.test(expected) ||
      !Number.isSafeInteger(maximum) || maximum <= 0 || maximum > 16 * 1024 * 1024 || await realpath(path) !== path) throw bad()
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW)
  try {
    const before = await file.stat()
    if (!before.isFile() || before.uid !== process.getuid?.() || (before.mode & 0o022) !== 0 || before.size <= 0 || before.size > maximum) throw bad()
    const bytes = Buffer.alloc(before.size)
    let offset = 0
    while (offset < bytes.length) {
      const result = await file.read(bytes, offset, bytes.length - offset, offset)
      if (result.bytesRead === 0) throw bad()
      offset += result.bytesRead
    }
    const after = await file.stat()
    if (after.dev !== before.dev || after.ino !== before.ino || after.size !== before.size || hash(bytes) !== expected) throw bad()
    return bytes
  } finally { await file.close() }
}
export async function loadP42Runner({ runner, bundles, scriptHash, frameHash }) {
  if (typeof runner !== 'string' || typeof bundles !== 'string' || !isAbsolute(runner) || !isAbsolute(bundles) || await realpath(bundles) !== bundles) throw bad()
  const runnerDir = dirname(runner), runnerRoot = dirname(runnerDir)
  if (basename(runner) !== 'p42-runner.ts' || basename(runnerDir) !== 'e2e' ||
      await realpath(runnerDir) !== runnerDir || await realpath(runnerRoot) !== runnerRoot) throw bad()
  for (const directory of [bundles, runnerRoot, runnerDir]) {
    const info = await stat(directory)
    if (!info.isDirectory() || info.uid !== process.getuid?.() || (info.mode & 0o077) !== 0) throw bad()
  }
  for (const [name, expected] of Object.entries(roster)) await readPinned(join(runnerDir, name), expected, 1024 * 1024)
  const script = await readPinned(join(bundles, 'script.js'), scriptHash, 16 * 1024 * 1024)
  const frameScript = await readPinned(join(bundles, 'frame.js'), frameHash, 16 * 1024 * 1024)
  const module = await import(pathToFileURL(runner).href)
  if (typeof module.openP42App !== 'function') throw bad()
  return Object.freeze({ openP42App: module.openP42App, bundles: Object.freeze({ script, scriptSha256: scriptHash, frameScript, frameScriptSha256: frameHash }) })
}
