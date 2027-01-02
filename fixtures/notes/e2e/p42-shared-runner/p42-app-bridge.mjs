/** TEST-only shared browser bridge. Owned once by the shared paired runner and
 * loaded by both paired applications from pinned bytes. Node builtins only: it
 * never opens a Host, Area, database, transport or browser, and it never owns
 * application policy, Subjects, Areas or stores. */
import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, open, readFile, realpath, unlink } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const LOADER = 'fc2d26d5f07de7151a64431142f84af56f88174bdd2f2d9fb55f3aa8f9404e12'
const EFFECT_VERSION = '4.2.2'
const LIMIT = 1024 * 1024

const unavailable = app => new Error(`${app}-unavailable`)
const record = value => value !== null && typeof value === 'object'
const digest = value => createHash('sha256').update(value).digest('hex')
const object = value => value !== null && typeof value === 'object'

/** Read one owner-only, bounded, pinned file without following its final symlink. */
async function pinned(app, path, expected, maximum) {
  if (!isAbsolute(path) || !/^[a-f0-9]{64}$/u.test(expected) || await realpath(path) !== path) throw unavailable(app)
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW)
  try {
    const before = await file.stat()
    if (!before.isFile() || before.uid !== process.getuid?.() || (before.mode & 0o022) !== 0 || before.size <= 0 || before.size > maximum) throw unavailable(app)
    const bytes = Buffer.alloc(before.size)
    let offset = 0
    while (offset < bytes.length) {
      const result = await file.read(bytes, offset, bytes.length - offset, offset)
      if (result.bytesRead === 0) throw unavailable(app)
      offset += result.bytesRead
    }
    const after = await file.stat()
    if (after.dev !== before.dev || after.ino !== before.ino || after.size !== before.size || digest(bytes) !== expected) throw unavailable(app)
    return bytes
  } finally { await file.close() }
}

/** Boot the shared loader from its pinned bytes and verify the runner roster through it. */
export async function bootP42Loader(app, loaderPath) {
  const bytes = await pinned(app, loaderPath, LOADER, LIMIT)
  const module = await import('data:text/javascript;base64,' + bytes.toString('base64'))
  if (!record(module) || typeof module.readPinned !== 'function' || typeof module.loadP42Runner !== 'function') throw unavailable(app)
  const read = module.readPinned, load = module.loadP42Runner
  return Object.freeze({
    readPinned: async (path, expected, maximum) => {
      const result = await Reflect.apply(read, module, [path, expected, maximum])
      if (!(result instanceof Uint8Array)) throw unavailable(app)
      return result
    },
    load: async input => {
      const loaded = await Reflect.apply(load, module, [input])
      if (!record(loaded) || typeof loaded.openP42App !== 'function' || !record(loaded.bundles)) throw unavailable(app)
      return loaded
    },
  })
}

/** Accept only the child handle shape the paired runner actually issues. */
function isChild(value) {
  if (!object(value) || !object(value.assets)) return false
  return 'presentation' in value && 'input' in value && typeof value.current === 'function' && value.signal instanceof AbortSignal &&
    typeof value.close === 'function' && typeof value.assets.issue === 'function' && typeof value.assets.consume === 'function' &&
    typeof value.assets.ack === 'function' && typeof value.assets.stop === 'function'
}

/** Resolve the application's own Host/testing and Effect copies once and return the
 * child-opening driver. The caller passes the module URLs it resolved itself. */
export async function openChildDriver({ app, host, testing }) {
  const hostPath = await realpath(fileURLToPath(host))
  const testingPath = await realpath(fileURLToPath(testing))
  if (dirname(hostPath) !== dirname(testingPath)) throw unavailable(app)
  const effectPath = await realpath(createRequire(pathToFileURL(hostPath)).resolve('effect'))
  const effectPackage = JSON.parse(await readFile(resolve(dirname(effectPath), '../package.json'), 'utf8'))
  if (!object(effectPackage) || effectPackage.version !== EFFECT_VERSION || !object(effectPackage.exports) ||
      effectPackage.exports['.'] !== './dist/index.js') throw unavailable(app)
  const testingModule = await import(pathToFileURL(testingPath).href)
  const effectModule = await import(pathToFileURL(effectPath).href)
  if (!object(testingModule) || typeof testingModule.withTestOpening !== 'function' || !object(effectModule) ||
      !object(effectModule.Effect) || typeof effectModule.Effect.runPromise !== 'function') throw unavailable(app)
  const withOpening = testingModule.withTestOpening, effectOwner = effectModule.Effect, runPromise = effectOwner.runPromise
  if (typeof runPromise !== 'function') throw unavailable(app)
  return Object.freeze({
    withOpening,
    runChild: async effect => {
      const result = await Reflect.apply(runPromise, effectOwner, [effect])
      if (!isChild(result)) throw unavailable(app)
      return result
    },
  })
}

/** Validate the run root owned by one application process. */
export async function ownedRoot(app, root) {
  if (!isAbsolute(root) || await realpath(root) !== root) throw unavailable(app)
  const info = await lstat(root)
  if (!info.isDirectory() || info.isSymbolicLink() || info.uid !== process.getuid?.() || (info.mode & 0o077) !== 0) throw unavailable(app)
  return root
}

/** Validate the browser transport shape every paired application receives. */
export function assertTransport(app, value) {
  if (!record(value) || typeof value !== 'object' || typeof value.origin !== 'string' ||
      typeof value.cookieName !== 'string' || !Array.isArray(value.sessions) || value.sessions.length === 0 ||
      !(value.held instanceof Promise) || typeof value.releaseHeld !== 'function' || typeof value.retireContext !== 'function' ||
      typeof value.close !== 'function' || typeof value.retainedCopies !== 'function' || typeof value.custodySnapshots !== 'function') {
    throw unavailable(app)
  }
  return value
}

/** Publish one private session file, then gate release, retirement and cleanup in order. */
export function createBrowserGate({ app, sessionPath, beforeRetire, beforeTransportClose, afterTransportClose }) {
  const fail = () => new Error(`${app}-unavailable`)
  const bounded = async (work, reason) => {
    let timer
    try { await Promise.race([work, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(reason)), 10000) })]) }
    finally { if (timer !== undefined) clearTimeout(timer) }
  }
  let retired = false
  const listeners = new Set()
  let retirement, closing, identity
  const remove = async () => {
    const now = await lstat(sessionPath)
    if (identity === undefined || !now.isFile() || now.dev !== identity.dev || now.ino !== identity.ino) throw fail()
    await unlink(sessionPath)
    identity = undefined
  }
  return Object.freeze({
    onRetired: listener => {
      if (retired) { listener(); return () => {} }
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    publish: async session => {
      const file = await open(sessionPath, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600)
      try {
        const created = await file.stat()
        if (!created.isFile() || created.uid !== process.getuid?.() || (created.mode & 0o777) !== 0o600) throw fail()
        identity = { dev: created.dev, ino: created.ino }
        await file.writeFile(JSON.stringify(session))
        await file.sync()
      } finally { await file.close() }
      return sessionPath
    },
    remove,
    release: async transport => {
      await bounded(transport.held, `${app}-held-timeout`)
      transport.releaseHeld()
    },
    retire: transport => {
      return retirement ??= (async () => {
        if (beforeRetire !== undefined) await beforeRetire(transport, bounded)
        retired = true
        for (const listener of listeners) listener()
        listeners.clear()
        transport.releaseHeld()
        await transport.retireContext(0)
      })()
    },
    close: transport => {
      if (retirement === undefined) return Promise.reject(fail())
      return closing ??= (async () => {
        await retirement
        if (beforeTransportClose !== undefined) await beforeTransportClose()
        await transport.close()
        if (transport.retainedCopies().some(value => value !== 0) ||
            transport.custodySnapshots().some(value => !value.closed || value.reservedBytes !== 0 || value.reservations !== 0)) {
          throw new Error(`${app}-cleanup-unsettled`)
        }
        if (afterTransportClose !== undefined) await afterTransportClose()
        await remove()
      })()
    },
  })
}
