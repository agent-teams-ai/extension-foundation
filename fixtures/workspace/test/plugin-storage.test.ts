import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { packageDigest } from '@extension-foundation/core'
import type { Manifest, PackageContents } from '@extension-foundation/core'
import { test } from 'node:test'
import { Client } from 'pg'
import { historyChecks, storageChecks } from '@extension-foundation/host/testing'
import { openWorkspaceStorage } from '../src/plugin-storage.ts'

const socket = process.env['EF_WORKSPACE_TEST_SOCKET']
const dataDirectory = process.env['EF_WORKSPACE_TEST_DATA_DIR']
const keyFile = process.env['EF_WORKSPACE_TEST_KEY_FILE']
const config = { host: socket, database: 'postgres', user: 'ef_owner' }
const owner = async (initialize = false) => {
  if (socket === undefined) throw new Error('EF_WORKSPACE_TEST_SOCKET must name the private withPostgres socket')
  if (dataDirectory === undefined) throw new Error('EF_WORKSPACE_TEST_DATA_DIR must name the disposable cluster data directory')
  return openWorkspaceStorage(config, { initialize, dataDirectory, ...(keyFile === undefined ? {} : { secretKeyFile: keyFile }) })
}

for (const check of storageChecks(async () => {
  const opened = await owner(true)
  await opened.reset()
  return { storage: opened.storage, dispose: opened.close }
})) test(check.name, { timeout: 15000 }, check.run)

for (const check of historyChecks(async () => {
  const opened = await owner(true)
  await opened.reset()
  return { history: opened.history, dispose: opened.close }
})) test(check.name, { timeout: 15000 }, check.run)

const hash = (bytes: string | Uint8Array) => createHash('sha256').update(bytes).digest('hex')
const executable = new TextEncoder().encode("export default 'workspace-test'; export const location = import.meta.url;\n")
const manifest: Manifest = {
  format: 1, id: 'sample/workspace', version: '1.0.0', title: 'Workspace', builtWith: '0.2.0',
  contributes: [], needs: [], opens: { places: [], items: [], operations: [], events: [] },
  requires: [], state: [], settings: [], environment: [],
  files: [{ path: 'logic/run.js', digest: `sha256:${hash(executable)}`, size: executable.length, purpose: 'logic' }],
}
const packageId = packageDigest(manifest, hash)
const contents = (): PackageContents => ({ digest: packageId, manifest, files: new Map([['logic/run.js', Uint8Array.from(executable)]]) })
const tuple = { packageDigest: packageId, path: 'logic/run.js', fileDigest: manifest.files[0]!.digest, size: executable.length }

test('workspace secrets encrypt, authenticate and survive owner reopen', { timeout: 15000 }, async () => {
  const first = await owner(true)
  let second: Awaited<ReturnType<typeof owner>> | undefined
  let inspector: Client | undefined
  try {
    await first.reset()
    const vault = first.secrets
    if (vault === undefined) throw new Error('workspace-test-secret-key-required')
    const synthetic = 'workspace synthetic sentinel'
    await vault.put('sample/ref', synthetic)
    await vault.put('sample/empty', '')
    assert.ok(await vault.get('sample/ref') === synthetic)
    assert.ok(await vault.get('sample/empty') === '')
    inspector = new Client(config); await inspector.connect()
    const raw = await inspector.query<{ sealed: Buffer }>('SELECT sealed FROM workspace_test_secret WHERE ref=$1', ['sample/ref'])
    assert.ok(raw.rows[0] !== undefined && !raw.rows[0].sealed.includes(Buffer.from(synthetic)))
    await first.close()
    await assert.rejects(vault.put('sample/stale', synthetic), /owner-lost/)
    second = await owner()
    const reopened = second.secrets
    if (reopened === undefined) throw new Error('workspace-test-secret-key-required')
    assert.ok(await reopened.get('sample/ref') === synthetic)
    await inspector.query("UPDATE workspace_test_secret SET sealed=set_byte(sealed,0,get_byte(sealed,0) # 255) WHERE ref=$1", ['sample/ref'])
    await assert.rejects(reopened.get('sample/ref'))
    assert.ok(await reopened.get('sample/empty') === '')
  } finally {
    await inspector?.end()
    await second?.close(); await second?.cleanupExecution()
    await first.close(); await first.cleanupExecution()
  }
})

test('workspace secrets retirement fences queued and late puts after reopen', { timeout: 15000 }, async () => {
  const first = await owner(true)
  let second: Awaited<ReturnType<typeof owner>> | undefined
  let inspector: Client | undefined
  try {
    await first.reset()
    const vault = first.secrets
    if (vault === undefined) throw new Error('workspace-test-secret-key-required')
    const synthetic = 'workspace synthetic sentinel'
    await vault.put('sample/retired', synthetic)
    const held = first.holdForTest(1)
    const removal = vault.remove('sample/retired')
    const late = vault.put('sample/retired', synthetic)
    await Promise.all([held, removal, late])
    assert.ok(await vault.get('sample/retired') === undefined)
    await vault.put('sample/settled', synthetic)
    await vault.remove('sample/settled', 'settled')
    inspector = new Client(config); await inspector.connect()
    const raw = await inspector.query<{ ref: string; sealed: Buffer | null }>('SELECT ref,sealed FROM workspace_test_secret ORDER BY ref')
    assert.ok(raw.rows.length === 1 && raw.rows[0]?.ref === 'sample/retired' && raw.rows[0]?.sealed === null)
    await first.close()
    second = await owner()
    const reopened = second.secrets
    if (reopened === undefined) throw new Error('workspace-test-secret-key-required')
    await reopened.put('sample/retired', synthetic)
    assert.ok(await reopened.get('sample/retired') === undefined)
    await assert.rejects(vault.put('sample/stale', synthetic), /owner-lost/)
  } finally {
    await inspector?.end()
    await second?.close(); await second?.cleanupExecution()
    await first.close(); await first.cleanupExecution()
  }
})

test('workspace files verify, detach, execute, revoke and clean the settled owner', { timeout: 15000 }, async () => {
  const opened = await owner(true)
  try {
    await opened.reset()
    const input = contents()
    const writing = opened.files.put(input)
    input.files.get('logic/run.js')![0] = 0
    await writing
    const read = await opened.files.read(tuple, new AbortController().signal)
    assert.deepEqual(read, executable)
    read[0] = 0
    assert.deepEqual(await opened.files.read(tuple, new AbortController().signal), executable)
    assert.equal((await opened.files.load(packageId, tuple.path) as { default: string }).default, 'workspace-test')
    for (const bad of [{ ...tuple, path: '../bad' }, { ...tuple, fileDigest: 'sha256:' + 'b'.repeat(64) }, { ...tuple, size: tuple.size + 1 }]) {
      await assert.rejects(opened.files.read(bad, new AbortController().signal), { code: 'resource-unavailable' })
    }
    const abort = new AbortController(); abort.abort()
    await assert.rejects(opened.files.read(tuple, abort.signal))
    await opened.files.remove(packageId)
    await assert.rejects(opened.files.read(tuple, new AbortController().signal), { code: 'resource-unavailable' })
    await assert.rejects(opened.files.load(packageId, tuple.path))
    await assert.rejects(opened.cleanupExecution(), /owner-still-live/)
  } finally { await opened.close(); await opened.cleanupExecution() }
})

test('workspace files fence a lost owner and reopen at a new execution path', { timeout: 30000 }, async () => {
  const first = await owner(true)
  let second: Awaited<ReturnType<typeof owner>> | undefined
  let inspector: Client | undefined
  try {
    await first.reset()
    await first.files.put(contents())
    const old = await first.files.load(packageId, tuple.path) as { location: string }
    inspector = new Client(config); await inspector.connect()
    const held = assert.rejects(first.holdForTest(15))
    const deadline = Date.now() + 5000
    for (;;) {
      const row = await inspector.query<{ waiting: boolean }>(
        "SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE pid=$1 AND application_name=$2 AND state='active' AND query LIKE 'SELECT pg_sleep%') AS waiting",
        [first.backendPid, first.applicationName],
      )
      if (row.rows[0]?.waiting === true) break
      if (Date.now() >= deadline) throw new Error('workspace-test-active-query-not-observed')
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    const ended = await inspector.query<{ ended: boolean }>("SELECT pg_terminate_backend(pid) AS ended FROM pg_stat_activity WHERE pid=$1 AND application_name=$2 AND datname='postgres' AND usename='ef_owner' AND state='active' AND query LIKE 'SELECT pg_sleep%'", [first.backendPid, first.applicationName])
    assert.equal(ended.rows[0]?.ended, true)
    let stopTimer: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([first.lost, new Promise<never>((_, reject) => {
        stopTimer = setTimeout(() => reject(new Error('workspace-test-owner-loss-not-observed')), 5000)
      })])
    } finally { if (stopTimer !== undefined) clearTimeout(stopTimer) }
    await held
    await assert.rejects(first.files.read(tuple, new AbortController().signal), /owner-lost/)
    second = await owner()
    assert.deepEqual(await second.files.read(tuple, new AbortController().signal), executable)
    const current = await second.files.load(packageId, tuple.path) as { location: string }
    assert.notEqual(current.location, old.location)
  } finally {
    await inspector?.end()
    await second?.close(); await second?.cleanupExecution()
    await first.close(); await first.cleanupExecution()
  }
})

test('workspace files survive reopen and refuse corrupt or partially committed rows', { timeout: 15000 }, async () => {
  const first = await owner(true)
  let second: Awaited<ReturnType<typeof owner>> | undefined
  let inspector: Client | undefined
  try {
    await first.reset()
    await first.files.put(contents())
    await first.close(); await first.cleanupExecution()
    second = await owner()
    assert.deepEqual(await second.files.read(tuple, new AbortController().signal), executable)
    inspector = new Client(config); await inspector.connect()
    await inspector.query('UPDATE workspace_test_resource SET bytes=$1 WHERE digest=$2 AND path=$3', [Buffer.alloc(executable.length), packageId, tuple.path])
    await assert.rejects(second.files.read(tuple, new AbortController().signal), { code: 'resource-unavailable' })
    await assert.rejects(second.files.load(packageId, tuple.path), { code: 'resource-unavailable' })
    await second.files.put(contents())
    await inspector.query(`CREATE FUNCTION workspace_test_reject_resource() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test rejection'; END $$`)
    await inspector.query('CREATE TRIGGER workspace_test_reject_resource BEFORE INSERT ON workspace_test_resource FOR EACH ROW EXECUTE FUNCTION workspace_test_reject_resource()')
    await assert.rejects(second.files.put(contents()))
    assert.deepEqual(await second.files.read(tuple, new AbortController().signal), executable)
  } finally {
    await inspector?.end()
    await second?.close(); await second?.cleanupExecution()
    await first.close(); await first.cleanupExecution()
  }
})

test('history keeps all finishes and a pruned id remains reserved', { timeout: 15000 }, async () => {
  const opened = await owner(true)
  let reopened: Awaited<ReturnType<typeof owner>> | undefined
  try {
    await opened.reset()
    const start = { kind: 'started', id: 's', area: 'team', at: 1, activity: 'a', root: 'root',
      subject: { kind: 'person', id: 'ann' }, target: 'test/action', effect: 'read', objects: [] } as const
    const finish = { kind: 'finished', id: 'f1', area: 'team', at: 2, activity: 'a',
      plugin: 'test/one', result: 'done', objects: [] } as const
    await opened.history.append(finish)
    await opened.history.append(start)
    await opened.history.append({ ...finish, id: 'f2', at: 3, plugin: 'test/two' })
    const page = await opened.history.scan({ area: 'team', plugin: 'test/one' }, 1)
    assert.deepEqual(page.lines.map(line => line.id), ['f1', 's', 'f2'])
    await opened.history.prune({ area: 'team', decisions: false, before: 4, keep: 100, installed: [] })
    assert.equal((await opened.history.query({ area: 'team' }, 10)).length, 0)
    await opened.close()
    reopened = await owner()
    await reopened.history.append(start)
    assert.equal((await reopened.history.query({ area: 'team' }, 10)).length, 0)
  } finally { await reopened?.close(); await opened.close() }
})

test('history survives release, snapshots input and fences the old owner', { timeout: 15000 }, async () => {
  const first = await owner(true)
  let next: Awaited<ReturnType<typeof owner>> | undefined
  try {
    await first.reset()
    const token = await first.storage.installationSlots.claim()
    const line = { kind: 'decision', id: 'one', area: 'team', at: 1, plugin: 'test/one',
      by: { kind: 'person', id: 'alice' }, what: 'allow', objects: [] } as const
    const pending = first.history.append(line)
    Object.assign(line, { what: 'mutated' })
    await pending
    await first.storage.installationSlots.release(token)
    next = await owner()
    assert.equal((await next.history.query({ area: 'team' }, 10))[0]?.kind, 'decision')
    const restored = (await next.history.query({ area: 'team' }, 10))[0]
    assert.equal(restored?.kind === 'decision' && restored.what, 'allow')
    await assert.rejects(first.history.append(line), /owner-lost/)
    assert.equal((await next.history.query({ area: 'team' }, 10)).length, 1)
  } finally {
    await next?.close()
    await first.close()
  }
})

test('release fences the old facet before another writer opens', { timeout: 15000 }, async () => {
  const first = await owner(true)
  let inspector: Client | undefined
  let successor: Awaited<ReturnType<typeof owner>> | undefined
  try {
    await first.reset()
    const token = await first.storage.installationSlots.claim()
    const slot = await first.storage.installationSlots.observe('profile/slot', token, { vacant: true })
    const saved = await first.storage.save({ kind: 'state', key: 'scope/item', value: 'first', expected: 'absent' })
    assert.equal(saved.saved, true)
    if (!saved.saved) throw new Error('first record missing')
    inspector = new Client(config)
    await inspector.connect()
    const held = first.holdForTest(2)
    const deadline = Date.now() + 5000
    for (;;) {
      const row = await inspector.query<{ waiting: boolean }>(
        "SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE pid=$1 AND state='active' AND query LIKE 'SELECT pg_sleep%') AS waiting",
        [first.backendPid],
      )
      if (row.rows[0]?.waiting === true) break
      if (Date.now() >= deadline) throw new Error('workspace-test-active-query-not-observed')
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    let released = false
    const closing = first.storage.installationSlots.release(token).then(() => { released = true })
    const contention = await inspector.query<{ acquired: boolean }>('SELECT pg_try_advisory_lock($1::integer, $2::integer) AS acquired', [116223, 43301])
    assert.equal(contention.rows[0]?.acquired, false)
    assert.equal(released, false, 'physical lock must remain while an already started query is active')
    await held
    await closing
    await inspector.end(); inspector = undefined
    successor = await owner()
    const freshToken = await successor.storage.installationSlots.claim()
    assert.notEqual(freshToken, token)
    const current = await successor.storage.save({ kind: 'state', key: 'scope/item', value: 'second', expected: saved.revision })
    assert.equal(current.saved, true)
    await assert.rejects(first.storage.save({ kind: 'state', key: 'scope/item', value: 'old', expected: saved.revision }), /owner-lost/)
    await assert.rejects(first.storage.installationSlots.compare({ key: 'profile/slot', owner: token, condition: slot.condition, value: null }), /owner-lost/)
    assert.equal((await successor.storage.read('state', 'scope/item'))?.value, 'second')
  } finally {
    await successor?.close()
    await inspector?.end()
    await first.close()
  }
})

test('one writer excludes a second; lost session cannot write after durable reopen', { timeout: 30000 }, async () => {
  const first = await owner(true)
  let contender: Client | undefined
  let successor: Awaited<ReturnType<typeof owner>> | undefined
  try {
    await first.reset()
    const token = await first.storage.installationSlots.claim()
    assert.equal((await first.storage.installationSlots.session()).owner, token)
    await assert.rejects(first.storage.installationSlots.claim(), /writer-already-claimed/)
    const saved = await first.storage.save({ kind: 'state', key: 'scope/item', value: 'first', expected: 'absent' })
    assert.equal(saved.saved, true)
    if (!saved.saved) throw new Error('first record missing')
    await assert.rejects(owner(), /owner-busy/)
    contender = new Client(config)
    await contender.connect()
    const active = assert.rejects(first.holdForTest(15))
    const late = assert.rejects(first.storage.save({ kind: 'state', key: 'scope/item', value: 'queued-old', expected: saved.revision }))
    const deadline = Date.now() + 5000
    for (;;) {
      const row = await contender.query<{ waiting: boolean }>(
        "SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE pid=$1 AND state='active' AND query LIKE 'SELECT pg_sleep%') AS waiting",
        [first.backendPid],
      )
      if (row.rows[0]?.waiting === true) break
      if (Date.now() >= deadline) throw new Error('workspace-test-active-query-not-observed')
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    const terminated = await contender.query<{ ended: boolean }>("SELECT pg_terminate_backend(pid) AS ended FROM pg_stat_activity WHERE pid=$1 AND application_name=$2 AND datname='postgres' AND usename='ef_owner' AND state='active' AND query LIKE 'SELECT pg_sleep%'", [first.backendPid, first.applicationName])
    assert.equal(terminated.rows[0]?.ended, true)
    let stopTimer: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([first.lost, new Promise<never>((_, reject) => {
        stopTimer = setTimeout(() => reject(new Error('workspace-test-owner-loss-not-observed')), 5000)
      })])
    } finally { if (stopTimer !== undefined) clearTimeout(stopTimer) }
    await active
    await late
    await assert.rejects(first.storage.save({ kind: 'state', key: 'scope/item', value: 'stale', expected: saved.revision }), /owner-lost/)
    successor = await owner()
    assert.equal((await successor.storage.read('state', 'scope/item'))?.value, 'first')
    const current = await successor.storage.save({ kind: 'state', key: 'scope/item', value: 'second', expected: saved.revision })
    assert.equal(current.saved, true)
    await assert.rejects(first.storage.save({ kind: 'state', key: 'scope/item', value: 'late', expected: saved.revision }), /owner-lost/)
    assert.equal((await successor.storage.read('state', 'scope/item'))?.value, 'second')
  } finally {
    await successor?.close()
    await contender?.end()
    await first.close()
  }
})
