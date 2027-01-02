import { createHash, randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { constants } from 'node:fs'
import { copyFile, lstat, mkdir, mkdtemp, open, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join, resolve, sep } from 'node:path'
import { withPostgres } from './project-postgres.ts'
import { runFile } from './native-tools.ts'

// This runner observes one TEST child. An unresolved child keeps its own cluster.
const bin = process.env['EF_PROJECT_POSTGRES_BIN']
const app = process.env['EF_WORKSPACE_JOIN_APP']
const input = process.env['EF_C33_INPUT']
const retainedLog = process.env['EF_WORKSPACE_JOIN_LOG']
const scenario = process.env['EF_WORKSPACE_JOIN_CASE'] ?? 'read'
if (scenario !== 'read' && scenario !== 'write' && scenario !== 'loss' && scenario !== 'contender' && scenario !== 'isolation' && scenario !== 'publication') throw new Error('workspace-test-join-case-invalid')
if (!bin || !app || !input || !retainedLog || !isAbsolute(bin) || !isAbsolute(app) || !isAbsolute(input) || !isAbsolute(retainedLog)) throw new Error('verified TEST paths required')
// The publication case accepts only the retained private TEST bytes and the
// existing P4.3 prepared Workspace app. This does not fetch or rebuild them.
if (scenario === 'publication') {
  const manifestPath = new URL('../../../fixtures/workspace/test/publication-inputs.json', import.meta.url)
  const pins = JSON.parse(await readFile(manifestPath, 'utf8')) as {
    readonly archives: Readonly<Record<string, string>>; readonly prepared: Readonly<Record<string, string>>
  }
  const verify = async (folder: string, entries: Readonly<Record<string, string>>): Promise<void> => {
    for (const [name, expected] of Object.entries(entries)) {
      if (!/^[a-zA-Z0-9._/-]+$/u.test(name) || name.split('/').some(part => part === '..' || part === '') || !/^[a-f0-9]{64}$/u.test(expected)) {
        throw new Error('workspace-publication-input-manifest-invalid')
      }
      const actual = createHash('sha256').update(await readFile(join(folder, name))).digest('hex')
      if (actual !== expected) throw new Error(`workspace-publication-input-mismatch: ${name}`)
    }
  }
  await verify(input, pins.archives)
  await verify(app, pins.prepared)
  // Recheck every installed local package against its pinned archive. A previous
  // prepare-only receipt does not authenticate a subsequently changed app.
  const pairs = [
    ['@extension-foundation/core', 'ef-core.tgz'], ['@extension-foundation/host', 'ef-host.tgz'],
    ['@get-modular/core', 'gm-node-core.tgz'], ['@get-modular/assembly', 'gm-node-assembly.tgz'],
    ['@get-modular/resources', 'gm-node-resources.tgz'], ['@test/projects-history-contract', 'history-sdk.tgz'],
    ['@acme/projects-contract', 'acme-sdk.tgz'], ['@notes/app-contract', 'notes-sdk.tgz'],
  ] as const
  const appRoot = await realpath(app)
  const installedRoot = await realpath(join(app, 'node_modules/.pnpm'))
  if (!installedRoot.startsWith(appRoot + sep)) throw new Error('workspace-publication-install-outside-app')
  const verifyRoot = await mkdtemp(join(tmpdir(), 'workspace-publication-parity-'))
  try {
    for (const [name, archive] of pairs) {
      const installed = await realpath(join(app, 'node_modules', name))
      if (!installed.startsWith(installedRoot + sep)) throw new Error('workspace-publication-package-outside-install')
      const unpacked = join(verifyRoot, 'unpacked')
      await mkdir(unpacked)
      await runFile('tar', ['-xzf', join(input, archive), '-C', unpacked], { timeout: 30000 })
      await runFile('diff', ['-qr', '--exclude=node_modules', join(unpacked, 'package'), installed], { timeout: 30000 })
      await rm(unpacked, { recursive: true, force: true })
    }
  } finally { await rm(verifyRoot, { recursive: true, force: true }) }
}
const root = await mkdtemp(join(tmpdir(), 'ef-workspace-postgres-'))
const marker = join(root, 'workspace-join.unsettled')
const contenderMarker = join(root, 'workspace-contender.unsettled')
const key = join(root, 'workspace-test.key')
const logPath = join(root, 'workspace-join.log')
let complete = false
let childMayExist = false
const writeMetadata = async (path: string, contents: string) => {
  const file = await open(path, 'wx', 0o600)
  try { await file.writeFile(contents); await file.sync() } finally { await file.close() }
  const directory = await open(root, 'r')
  try { await directory.sync() } finally { await directory.close() }
}
try {
  await writeFile(key, randomBytes(32), { flag: 'wx', mode: 0o600 })
  await withPostgres(bin, root, async socket => {
    const output = await open(logPath, 'wx', 0o600)
    try {
      // Parent creates this before spawn; only the child removes it after settlement.
      await writeMetadata(marker, 'workspace join owner pending\n')
      const environment = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('PG') && name !== 'NODE_TEST_CONTEXT'))
      childMayExist = true
      const child = spawn(process.execPath, [resolve(app, scenario === 'publication' ? 'join-publication.test.ts' : scenario === 'read' || scenario === 'isolation' ? 'join.test.ts' : 'join-write.test.ts')], {
        cwd: app, env: { ...environment, EF_WORKSPACE_TEST_SOCKET: socket, EF_WORKSPACE_TEST_DATA_DIR: join(root, 'data'),
          EF_WORKSPACE_TEST_KEY_FILE: key, EF_WORKSPACE_JOIN_MARKER: marker, EF_C33_INPUT: input,
          ...(scenario === 'publication' ? { EF_PG_HOST_ARCHIVE: join(input, 'ef-host.tgz') } : {}) },
        stdio: ['pipe', output.fd, output.fd, ...(scenario === 'contender' ? ['ipc' as const] : [])],
      })
      const childInput = child.stdin
      if (childInput === null) throw new Error('workspace-test-child-stdin-missing')
      child.unref()
      const outcome = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((ok, reject) => {
        child.once('error', reject)
        child.once('exit', (code, signal) => ok({ code, signal }))
      })
      void outcome.catch(() => {})
      const ready = scenario === 'contender' ? once(child, 'message') : undefined
      void ready?.catch(() => {})
      await new Promise<void>((ok, reject) => { child.once('spawn', ok); child.once('error', reject) }).catch(async error => {
        // No child was created, so no borrowed resource could have been acquired.
        if (child.pid === undefined) { childMayExist = false; await rm(marker) }
        throw error
      })
      const pid = child.pid
      if (pid === undefined) throw new Error(`workspace-test-child-pid-missing: ${marker}`)
      process.stderr.write(`Workspace TEST child pid ${pid}; marker ${marker}; log ${logPath}\n`)
      try {
        await writeMetadata(join(root, 'child-handle.json'), JSON.stringify({ pid, log: logPath, marker }) + '\n')
      } catch (cause) {
        // EOF prevents the child from acquiring anything; never kill it.
        childInput.end()
        let stop: ReturnType<typeof setTimeout> | undefined
        await Promise.race([outcome.catch(() => undefined), new Promise<void>(resolve => { stop = setTimeout(resolve, 5000) })])
          .finally(() => { if (stop !== undefined) clearTimeout(stop) })
        throw new AggregateError([cause], `workspace-test-child-handle-write-failed: pid ${pid}; marker ${marker}; log ${logPath}`)
      }
      childInput.end('S')
      if (scenario === 'contender') {
        if (ready === undefined) throw new Error('workspace-test-ready-missing')
        const bounded = async <T>(promise: Promise<T>): Promise<T> => {
          let limit: ReturnType<typeof setTimeout> | undefined
          try { return await Promise.race([promise, new Promise<never>((_, reject) => { limit = setTimeout(() => reject(new Error('workspace-test-ipc-timeout')), 60000) })]) }
          finally { if (limit !== undefined) clearTimeout(limit) }
        }
        const [message] = await bounded(Promise.race([ready, outcome.then(() => { throw new Error('workspace-test-primary-exited-early') })]))
        if (typeof message !== 'object' || message === null || !('kind' in message) || message.kind !== 'workspace-ready' ||
          !('pid' in message) || message.pid !== pid) throw new Error('workspace-test-ready-invalid')
        process.stderr.write(`Workspace TEST installed primary ready pid ${pid}\n`)
        await writeMetadata(contenderMarker, 'workspace contender owner pending\n')
        const contender = spawn(process.execPath, [resolve(app, 'owner-contender.ts')], {
          cwd: app, env: { ...environment, EF_WORKSPACE_TEST_SOCKET: socket, EF_WORKSPACE_TEST_DATA_DIR: join(root, 'data'),
            EF_WORKSPACE_TEST_KEY_FILE: key }, stdio: ['ignore', output.fd, output.fd, 'ipc'],
        })
        contender.unref()
        const contenderOutcome = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((ok, reject) => {
          contender.once('error', reject); contender.once('exit', (code, signal) => ok({ code, signal }))
        })
        void contenderOutcome.catch(() => {})
        const response = once(contender, 'message'); void response.catch(() => {})
        await bounded(new Promise<void>((ok, reject) => { contender.once('spawn', ok); contender.once('error', reject) }))
        const contenderPid = contender.pid
        if (contenderPid === undefined) throw new Error('workspace-test-contender-pid-missing')
        process.stderr.write(`Workspace TEST contender pid ${contenderPid}; marker ${contenderMarker}\n`)
        await writeMetadata(join(root, 'contender-handle.json'), JSON.stringify({ pid: contenderPid, marker: contenderMarker, log: logPath }) + '\n')
        contender.send('start')
        const [answer] = await bounded(Promise.race([response, contenderOutcome.then(() => { throw new Error('workspace-test-contender-exited-early') })]))
        if (typeof answer !== 'object' || answer === null || !('kind' in answer) || answer.kind !== 'refused' ||
          !('code' in answer) || answer.code !== 'workspace-test-owner-busy' || !('pid' in answer) || answer.pid !== contenderPid) throw new Error('workspace-test-contender-refusal-invalid')
        const exited = await bounded(contenderOutcome)
        if (exited.code !== 0 || exited.signal !== null) throw new Error('workspace-test-contender-exit-failed')
        await rm(contenderMarker)
        process.stderr.write('Workspace TEST second owner refused before Host startup\n')
        child.send('contender-refused')
      }
      let timer: ReturnType<typeof setTimeout> | undefined
      const result = await Promise.race([outcome, new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('workspace-test-child-unsettled')), 180000)
      })]).finally(() => { if (timer !== undefined) clearTimeout(timer) })
      if (result.code !== 0) throw new Error(`workspace-test-child-failed: ${String(result.code)} ${String(result.signal)}`)
      await copyFile(logPath, retainedLog, constants.COPYFILE_EXCL)
    } finally { await output.close() }
  }, { retainOnUnsettled: async () => {
    if (!childMayExist) return false
    for (const candidate of [marker, contenderMarker]) {
      try { await lstat(candidate); return true } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
      }
    }
    return false
  } })
  complete = true
} finally {
  if (complete) await rm(root, { recursive: true, force: true })
  else process.stderr.write(`Retained Workspace TEST evidence: ${root}\n`)
}
