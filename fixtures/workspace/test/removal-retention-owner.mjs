// One installed Workspace PG D2 removal/retention cohort: starts a private PostgreSQL 19 cluster,
// runs the child removal-retention test once, and retains the cluster and data when unsettled.
import { execFile, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { copyFile, mkdtemp, open, rm, writeFile } from 'node:fs/promises'
import { isAbsolute, join, resolve } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const bin = process.env.EF_PROJECT_POSTGRES_BIN
const app = process.env.EF_WORKSPACE_JOIN_APP
const input = process.env.EF_C33_INPUT
const retainedLog = process.env.EF_WORKSPACE_RETENTION_LOG
const scratch = process.env.EF_WORKSPACE_RETENTION_SCRATCH
if (!bin || !app || !input || !retainedLog || !scratch) throw new Error('removal-retention TEST paths required')
for (const path of [bin, app, input, retainedLog, scratch]) if (!isAbsolute(path)) throw new Error('absolute removal-retention TEST paths required')
const environment = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('PG') && name !== 'NODE_TEST_CONTEXT'))
environment.PGCONNECT_TIMEOUT = '5'
environment.LC_ALL = 'C'
const command = (name, args) => run(join(bin, name), args, { env: environment, timeout: 30_000, maxBuffer: 1024 * 1024 })
const control = (args) => run(join(bin, 'pg_ctl'), args, { env: environment, timeout: 30_000, maxBuffer: 1024 * 1024 })

const root = await mkdtemp(join(resolve(scratch), 'ef-workspace-postgres-'))
const data = join(root, 'data')
const socket = await mkdtemp('/tmp/ef-pg-')
const key = join(root, 'workspace-test.key')
const marker = join(root, 'workspace-join.unsettled')
const logPath = join(root, 'retention.log')
let started = false
let settled = false
const writeMetadata = async (path, contents) => {
  const file = await open(path, 'wx', 0o600)
  try { await file.writeFile(contents); await file.sync() } finally { await file.close() }
}
try {
  await writeFile(key, randomBytes(32), { flag: 'wx', mode: 0o600 })
  await writeFile(join(root, 'socket-path.json'), JSON.stringify({ socket, data, log: join(root, 'server.log') }) + '\n', { flag: 'wx', mode: 0o600 })
  for (const name of ['postgres', 'initdb', 'pg_ctl', 'psql']) {
    const found = await command(name, ['--version'])
    if (!/\(PostgreSQL\) 19\.0(?:\s|$)/u.test(found.stdout)) throw new Error('PostgreSQL 19.0 required: ' + name)
  }
  await command('initdb', ['--pgdata', data, '--username', 'ef_owner', '--auth-local=trust', '--auth-host=reject', '--encoding=UTF8', '--no-locale'])
  await writeFile(join(data, 'postgresql.conf'), "\nlisten_addresses = ''\nunix_socket_directories = '" + socket.replaceAll("'", "''") +
    "'\nunix_socket_permissions = 0700\nfsync = on\nfull_page_writes = on\nsynchronous_commit = on\n", { flag: 'a' })
  started = true
  await control(['start', '--pgdata', data, '--log', join(root, 'server.log'), '--wait', '--timeout=20'])
  await writeMetadata(marker, 'workspace removal-retention owner pending\n')
  const output = await open(logPath, 'wx', 0o600)
  let code, signal
  try {
    const child = spawn(process.execPath, [join(app, 'd2.test.ts')], {
      cwd: app,
      env: { ...environment, EF_WORKSPACE_TEST_SOCKET: socket, EF_WORKSPACE_TEST_DATA_DIR: data,
        EF_WORKSPACE_TEST_KEY_FILE: key, EF_WORKSPACE_JOIN_MARKER: marker, EF_C33_INPUT: input },
      stdio: ['ignore', output.fd, output.fd],
    })
    const result = await new Promise((ok, reject) => {
      const timer = setTimeout(() => reject(new Error('workspace-retention-child-unsettled')), 240000)
      child.once('error', error => { clearTimeout(timer); reject(error) })
      child.once('exit', (exitCode, exitSignal) => { clearTimeout(timer); ok({ exitCode, exitSignal }) })
    })
    code = result.exitCode
    signal = result.exitSignal
  } finally { await output.close() }
  if (code !== 0) throw new Error(`workspace-retention-child-failed: ${String(code)} ${String(signal)}`)
  await rm(marker, { force: true })
  await copyFile(logPath, retainedLog, 1 /* COPYFILE_EXCL */)
  await control(['stop', '--pgdata', data, '--mode=fast', '--wait', '--timeout=20'])
  await rm(root, { recursive: true, force: true })
  await rm(socket, { recursive: true, force: true })
  settled = true
  process.stdout.write(JSON.stringify({ status: 'passed', log: retainedLog }) + '\n')
} finally {
  if (!settled) {
    process.stderr.write(`Retained Workspace removal-retention TEST root: ${root}; socket: ${socket}; postgres started: ${started}\n`)
    process.exitCode = 1
  }
}
