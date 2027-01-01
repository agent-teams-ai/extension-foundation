import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Client } from 'pg'
import { openWorkspaceStorage } from '../src/plugin-storage.ts'

const socket = process.env['EF_WORKSPACE_TEST_SOCKET']
const dataDirectory = process.env['EF_WORKSPACE_TEST_DATA_DIR']
test('workspace authority separates areas, projects and persisted tasks', { timeout: 15000 }, async () => {
  if (socket === undefined || dataDirectory === undefined) throw new Error('private workspace test database required')
  const config = { host: socket, database: 'postgres', user: 'ef_owner' }
  const owner = await openWorkspaceStorage(config, { dataDirectory, initialize: true })
  const signal = new AbortController().signal
  let inspector: Client | undefined
  try {
    const app = owner.applicationData
    await app.seed({ members: [
      { area: 'org-a', person: 'manager', manager: true }, { area: 'org-b', person: 'manager', manager: true },
      { area: 'org-a', person: 'member-a', manager: false }, { area: 'org-b', person: 'member-b', manager: false },
    ], access: [
      { area: 'org-a', project: 'project-a', person: 'manager' }, { area: 'org-a', project: 'project-a', person: 'member-a' },
      { area: 'org-b', project: 'project-b', person: 'manager' }, { area: 'org-b', project: 'project-b', person: 'member-b' },
    ] })
    await assert.rejects(app.seed({ members: [{ area: 'org-a', person: 'intruder', manager: true }], access: [] }), /already-seeded/)
    await owner.storage.installationSlots.claim()
    await assert.rejects(app.seed({ members: [{ area: 'org-c', person: 'intruder', manager: true }], access: [] }), /seed-not-allowed/)
    assert.ok(await app.projectAccess('org-a', 'member-a', 'project-a'))
    assert.equal(await app.projectAccess('org-b', 'member-a', 'project-b'), undefined)
    assert.equal(await app.createTask('org-b', 'member-a', 'project-b', 'forbidden', signal), undefined)
    assert.equal(await app.manageProjects('org-a', 'member-a'), undefined)
    const manager = await app.manageProjects('org-a', 'manager')
    assert.ok(manager)
    const before = await app.projectAccess('org-a', 'member-a', 'project-a')
    const task = await app.createTask('org-a', 'member-a', 'project-a', 'approved', signal)
    assert.ok(task)
    const sibling = await app.projectAccess('org-b', 'member-b', 'project-b')
    assert.ok(sibling)
    const held = owner.holdForTest(1)
    const revoked = manager.revoke('member-a', 'project-a')
    assert.ok(before && !app.current('org-a', 'member-a', 'project-a', before))
    assert.ok(app.current('org-b', 'member-b', 'project-b', sibling))
    assert.ok(await app.projectAccess('org-b', 'member-b', 'project-b'))
    await held
    assert.equal(await revoked, true)
    assert.equal(await app.projectAccess('org-a', 'member-a', 'project-a'), undefined)
    assert.ok(before)
    assert.equal(app.current('org-a', 'member-a', 'project-a', before), false)
    assert.equal(await app.createTask('org-a', 'member-a', 'project-a', 'revoked', signal), undefined)
    assert.equal(await manager.grant('member-a', 'project-a'), true)
    assert.equal(app.current('org-a', 'member-a', 'project-a', before), false)
    const fresh = await app.projectAccess('org-a', 'member-a', 'project-a')
    assert.ok(fresh && fresh !== before && app.current('org-a', 'member-a', 'project-a', fresh))
    assert.ok(await app.projectAccess('org-b', 'member-b', 'project-b'))
    inspector = new Client(config); await inspector.connect()
    const rows = await inspector.query<{ area: string; project: string; title: string }>('SELECT area,project,title FROM workspace_test_task')
    assert.deepEqual(rows.rows, [{ area: 'org-a', project: 'project-a', title: 'approved' }])
  } finally { await inspector?.end(); await owner.close(); await owner.cleanupExecution() }
})
