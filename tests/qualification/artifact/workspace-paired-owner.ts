import { createHash, randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { lstat, mkdtemp, open, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { pairedInbox, pairedSend } from './workspace-paired-channel.ts'
import { withPostgres } from './project-postgres.ts'

const required = (name: string): string => {
  const value = process.env[name]
  if (value === undefined || value === '') throw new Error('paired-owner-input-invalid')
  return value
}
const root = await realpath(required('P43_CHILD_ROOT'))
const nonce = required('P43_CHILD_NONCE')
const archive = required('P43_BOB_ARCHIVE')
const bin = required('EF_PROJECT_POSTGRES_BIN')
const app = required('EF_WORKSPACE_JOIN_APP')
const input = required('EF_C33_INPUT')
if (process.env['P43_TEST_ONLY'] !== '1' || process.env['P43_APP'] !== 'workspace' ||
  !/^[0-9a-f]{48}$/.test(nonce) || ![archive, bin, app, input].every(isAbsolute)) throw new Error('paired-owner-input-invalid')
const inbox = pairedInbox(process.stdin, 1, true)
const send = (frame: unknown) => pairedSend(process.stdout, frame)
const request = (value: unknown): { id: number; command: string } => {
  if (typeof value !== 'object' || value === null || !('id' in value) || typeof value.id !== 'number' ||
    !Number.isSafeInteger(value.id) || value.id < 1 || !('command' in value) || typeof value.command !== 'string' ||
    Object.keys(value).length !== 2) throw new Error('paired-command-invalid')
  return { id: value.id, command: value.command }
}
const writeMetadata = async (path: string, contents: string) => {
  const file = await open(path, 'wx', 0o600)
  try { await file.writeFile(contents); await file.sync() } finally { await file.close() }
  const directory = await open(dirname(path), 'r')
  try { await directory.sync() } finally { await directory.close() }
}
async function main() {
  const first = request(await inbox.take())
  if (first.id !== 1 || first.command !== 'prepare') throw new Error('paired-prepare-invalid')
  const digest = createHash('sha256').update(await readFile(archive)).digest('hex')
  if (digest !== 'd808924ee5c3af8d5a70acdc40317a9da11948aa79cb709eeaed42ee0b14b750') throw new Error('paired-archive-mismatch')
  const database = await mkdtemp(join(root, 'ef-workspace-postgres-'))
  const marker = join(database, 'workspace-join.unsettled')
  const handle = join(root, 'workspace-host-handle.json')
  const key = join(database, 'workspace-test.key')
  const log = join(root, 'workspace-host.stderr.log')
  let complete = false, childMayExist = false
  let closeResult: { id: number; hostPid: number; hostExit: { code: number | null; signal: NodeJS.Signals | null } } | undefined
  try {
    await writeFile(key, randomBytes(32), { flag: 'wx', mode: 0o600 })
    await withPostgres(bin, database, async socket => {
      const output = await open(log, 'wx', 0o600)
      try {
        await writeMetadata(marker, 'workspace paired owner pending\n')
        childMayExist = true
        const environment = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('PG') && name !== 'NODE_TEST_CONTEXT'))
        const child = spawn(process.execPath, [resolve(app, 'paired-child.ts')], {
          cwd: app, env: { ...environment, TMPDIR: root, P43_WORKSPACE_OWNER_PID: String(process.pid), EF_C33_INPUT: input,
            EF_WORKSPACE_TEST_SOCKET: socket, EF_WORKSPACE_TEST_DATA_DIR: join(database, 'data'),
            EF_WORKSPACE_TEST_KEY_FILE: key, EF_WORKSPACE_JOIN_MARKER: marker },
          stdio: ['pipe', 'pipe', output.fd],
        })
        child.unref()
        const toChild = child.stdin, fromChild = child.stdout
        if (toChild === null || fromChild === null) throw new Error('paired-host-pipes-missing')
        const outcome = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((ok, reject) => {
          child.once('error', reject); child.once('exit', (code, signal) => ok({ code, signal }))
        })
        void outcome.catch(() => {})
        await new Promise<void>((ok, reject) => { child.once('spawn', ok); child.once('error', reject) }).catch(async error => {
          if (child.pid === undefined) { childMayExist = false; await rm(marker) }
          throw error
        })
        const pid = child.pid
        if (pid === undefined) throw new Error(`paired-host-pid-missing: ${marker}`)
        process.stderr.write(`Workspace paired Host pid ${pid}; marker ${marker}; log ${log}\n`)
        try { await writeMetadata(handle, JSON.stringify({ pid, ownerPid: process.pid, nonce, root, marker }) + '\n') }
        catch (error) {
          toChild.end()
          let timer: ReturnType<typeof setTimeout> | undefined
          await Promise.race([outcome.catch(() => undefined), new Promise<void>(ok => { timer = setTimeout(ok, 5000) })])
            .finally(() => { if (timer !== undefined) clearTimeout(timer) })
          throw new AggregateError([error], `paired-handle-failed: pid ${pid}; marker ${marker}`)
        }
        const incoming = pairedInbox(fromChild, 2, false)
        send({ id: 1, ok: true, result: { prepared: true, ownerPid: process.pid, hostPid: pid, nonce, handle, marker } })
        inbox.done()
        const start = request(await inbox.take())
        if (start.id !== 2 || start.command !== 'start') throw new Error('paired-start-invalid')
        pairedSend(toChild, start)
        const started = await incoming.take(); incoming.done()
        if (typeof started !== 'object' || started === null || !('id' in started) || started.id !== 2 ||
          !('ok' in started) || started.ok !== true) throw new Error('paired-start-refused')
        send(started)
        const ready = await incoming.take(); incoming.done()
        if (typeof ready !== 'object' || ready === null || !('kind' in ready) || ready.kind !== 'ready' ||
          !('pid' in ready) || ready.pid !== pid || !('ownerPid' in ready) || ready.ownerPid !== process.pid ||
          !('nonce' in ready) || ready.nonce !== nonce) throw new Error('paired-ready-invalid')
        send(ready); inbox.done()
        const ids = new Set<number>([1, 2])
        for (;;) {
          const raw = await inbox.take()
          if (raw === undefined) { toChild.end(); await outcome; throw new Error('paired-supervisor-eof') }
          const next = request(raw)
          if (ids.has(next.id) || ids.size >= 1000) throw new Error('paired-command-id-invalid')
          ids.add(next.id)
          pairedSend(toChild, next)
          const response = await incoming.take(); incoming.done()
          if (next.command === 'close') {
            if (typeof response !== 'object' || response === null || !('kind' in response) || response.kind !== 'host-closed' ||
              !('id' in response) || response.id !== next.id || !('pid' in response) || response.pid !== pid ||
              !('complete' in response) || response.complete !== true || !('settled' in response) || response.settled !== true) throw new Error('paired-host-unsettled')
            toChild.end()
            const hostExit = await outcome
            if (hostExit.code !== 0 || hostExit.signal !== null) throw new Error('paired-host-exit-failed')
            closeResult = { id: next.id, hostPid: pid, hostExit }
            break
          }
          if (typeof response !== 'object' || response === null || !('id' in response) || response.id !== next.id || !('ok' in response)) throw new Error('paired-reply-invalid')
          send(response); inbox.done()
        }
      } finally { await output.close() }
    }, { retainOnUnsettled: async () => {
      if (!childMayExist) return false
      try { await lstat(marker); return true } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return false
        throw error
      }
    } })
    if (closeResult === undefined) throw new Error('paired-close-missing')
    complete = true
  } finally {
    if (complete) await rm(database, { recursive: true, force: true })
    else process.stderr.write(`Retained Workspace paired TEST evidence: ${database}; marker: ${marker}\n`)
  }
  send({ id: closeResult.id, ok: true, result: { complete: true, settled: true, hostPid: closeResult.hostPid,
    hostExit: closeResult.hostExit, postgresStopped: true } })
}
void main().catch(error => { process.stderr.write(`workspace paired owner failed: ${String(error)}\n`); process.exitCode = 1 })
