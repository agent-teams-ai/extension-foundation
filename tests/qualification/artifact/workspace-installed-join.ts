import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { constants } from 'node:fs'
import { copyFile, lstat, mkdtemp, open, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { withPostgres } from './project-postgres.ts'

// This runner observes one TEST child. An unresolved child keeps its own cluster.
const bin = process.env['EF_PROJECT_POSTGRES_BIN']
const app = process.env['EF_WORKSPACE_JOIN_APP']
const input = process.env['EF_C33_INPUT']
const retainedLog = process.env['EF_WORKSPACE_JOIN_LOG']
const scenario = process.env['EF_WORKSPACE_JOIN_CASE'] ?? 'read'
if (scenario !== 'read' && scenario !== 'write' && scenario !== 'loss') throw new Error('workspace-test-join-case-invalid')
if (!bin || !app || !input || !retainedLog || !isAbsolute(bin) || !isAbsolute(app) || !isAbsolute(input) || !isAbsolute(retainedLog)) throw new Error('verified TEST paths required')
const root = await mkdtemp(join(tmpdir(), 'ef-workspace-postgres-'))
const marker = join(root, 'workspace-join.unsettled')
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
      const child = spawn(process.execPath, [resolve(app, scenario === 'read' ? 'join.test.ts' : 'join-write.test.ts')], {
        cwd: app, env: { ...environment, EF_WORKSPACE_TEST_SOCKET: socket, EF_WORKSPACE_TEST_DATA_DIR: join(root, 'data'),
          EF_WORKSPACE_TEST_KEY_FILE: key, EF_WORKSPACE_JOIN_MARKER: marker, EF_C33_INPUT: input },
        stdio: ['pipe', output.fd, output.fd],
      })
      const childInput = child.stdin
      if (childInput === null) throw new Error('workspace-test-child-stdin-missing')
      child.unref()
      const outcome = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((ok, reject) => {
        child.once('error', reject)
        child.once('exit', (code, signal) => ok({ code, signal }))
      })
      void outcome.catch(() => {})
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
      let timer: ReturnType<typeof setTimeout> | undefined
      const result = await Promise.race([outcome, new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('workspace-test-child-unsettled')), 180000)
      })]).finally(() => { if (timer !== undefined) clearTimeout(timer) })
      if (result.code !== 0) throw new Error(`workspace-test-child-failed: ${String(result.code)} ${String(result.signal)}`)
      await copyFile(logPath, retainedLog, constants.COPYFILE_EXCL)
    } finally { await output.close() }
  }, { retainOnUnsettled: async () => {
    if (!childMayExist) return false
    try { await lstat(marker); return true } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return false
      throw error
    }
  } })
  complete = true
} finally {
  if (complete) await rm(root, { recursive: true, force: true })
  else process.stderr.write(`Retained Workspace TEST evidence: ${root}\n`)
}
