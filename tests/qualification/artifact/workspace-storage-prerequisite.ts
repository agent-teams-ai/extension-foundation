import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { runFile } from './native-tools.ts'
import { withPostgres } from './project-postgres.ts'

// Explicit, isolated TEST entry. No application or shared database is used.
const bin = process.env['EF_PROJECT_POSTGRES_BIN']
if (bin === undefined || !isAbsolute(bin)) throw new Error('EF_PROJECT_POSTGRES_BIN must identify the qualified PostgreSQL 19.0 binaries')
const fixture = resolve('fixtures/workspace')
const database = await mkdtemp(join(tmpdir(), 'ef-workspace-postgres-'))
let complete = false
try {
  await withPostgres(bin, database, async socket => {
    const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('PG') && key !== 'NODE_TEST_CONTEXT'))
    try {
      const historyOnly = process.env['EF_WORKSPACE_TEST_SUITE'] === 'history'
      const filesOnly = process.env['EF_WORKSPACE_TEST_SUITE'] === 'files'
      const selection = historyOnly
        ? ['--test-name-pattern', '^(a line appended|a query selects|activity pages|activities are pruned|decisions of an installed|history survives|history keeps)']
        : filesOnly ? ['--test-name-pattern', '^workspace files'] : []
      const result = await runFile(process.execPath, ['--test', ...selection, 'test/plugin-storage.test.ts'], {
        cwd: fixture, env: { ...environment, EF_WORKSPACE_TEST_SOCKET: socket, EF_WORKSPACE_TEST_DATA_DIR: join(database, 'data') }, timeout: 120000, maxBuffer: 1024 * 1024,
      })
      process.stdout.write(result.stdout)
      process.stderr.write(result.stderr)
    } catch (cause) {
      if (cause instanceof Error) {
        const stdout: unknown = Reflect.get(cause, 'stdout'), stderr: unknown = Reflect.get(cause, 'stderr')
        if (typeof stdout === 'string') process.stdout.write(stdout)
        if (typeof stderr === 'string') process.stderr.write(stderr)
      }
      throw cause
    }
  })
  complete = true
} finally {
  if (complete) await rm(database, { recursive: true, force: true })
  else process.stderr.write(`Retained private Workspace TEST database: ${database}\n`)
}
