import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openWorkspaceStorage } from '../src/plugin-storage.ts'

test('a shared or network database is refused before opening a connection', async () => {
  for (const config of [
    { host: '127.0.0.1', database: 'postgres', user: 'ef_owner' },
    { host: '/tmp/other', database: 'postgres', user: 'ef_owner' },
    { host: '/tmp/ef-pg-test', database: 'production', user: 'ef_owner' },
    { host: '/tmp/ef-pg-test', database: 'postgres', user: 'other' },
    { host: '/tmp/ef-pg-test', database: 'postgres', user: 'ef_owner', port: 5433 },
  ]) await assert.rejects(openWorkspaceStorage(config, { dataDirectory: '/tmp/ef-workspace-postgres-test/data' }), /workspace-test-private-socket-required/)
})
