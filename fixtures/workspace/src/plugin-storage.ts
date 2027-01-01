import { randomUUID } from 'node:crypto'
import { realpath } from 'node:fs/promises'
import { basename, dirname } from 'node:path'
import { Client, type ClientConfig } from 'pg'
import type { Json } from '@extension-foundation/core'
import type { PluginStorage, StoredRecord } from '@extension-foundation/host'

/** A disposable TEST database only. This is not a production adapter or an E1 Host. */
export interface WorkspaceStorage {
  readonly storage: PluginStorage
  /** Only the test runner may empty its own disposable database. */
  readonly reset: () => Promise<void>
  /** Bounded diagnostic used only to interrupt an actual active database query. */
  readonly holdForTest: (seconds: number) => Promise<void>
  readonly backendPid: number
  readonly applicationName: string
  readonly lost: Promise<void>
  readonly close: () => Promise<void>
}

interface Row { key: string; revision: string; value: Json; condition: string }
const revision = (value: string): number => {
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('workspace-test-invalid-revision')
  return parsed
}
const stored = (row: Row): StoredRecord => ({ key: row.key, revision: revision(row.revision), value: row.value })
const encoded = (value: Json): string => JSON.stringify(value)

/**
 * The caller owns one private socket-only PostgreSQL database. A session lock and
 * every operation use the same dedicated Client; there is no pooled reconnection.
 */
export async function openWorkspaceStorage(config: ClientConfig, options: { readonly dataDirectory: string; readonly initialize?: boolean }): Promise<WorkspaceStorage> {
  if (typeof config.host !== 'string' || !/^\/tmp\/ef-pg-[A-Za-z0-9]+$/.test(config.host)
    || config.database !== 'postgres' || config.user !== 'ef_owner' || (config.port !== undefined && config.port !== 5432)) {
    throw new Error('workspace-test-private-socket-required')
  }
  if (basename(options.dataDirectory) !== 'data' || !/^ef-workspace-postgres-[A-Za-z0-9]+$/.test(basename(dirname(options.dataDirectory)))) throw new Error('workspace-test-private-data-required')
  const dataDirectory = await realpath(options.dataDirectory)
  const applicationName = `workspace-test-${randomUUID()}`
  const client = new Client({ host: config.host, database: config.database, user: config.user, port: 5432, ssl: false, connectionTimeoutMillis: 5000, application_name: applicationName })
  let live = true
  let signalLost!: () => void
  const lost = new Promise<void>(resolve => { signalLost = resolve })
  const markLost = (): void => { live = false; signalLost() }
  client.on('error', markLost)
  client.on('end', markLost)
  try {
    await client.connect()
    const cluster = await client.query<{ data: string; listen: string }>("SELECT current_setting('data_directory') AS data, current_setting('listen_addresses') AS listen")
    if (await realpath(cluster.rows[0]?.data ?? '') !== dataDirectory || cluster.rows[0]?.listen !== '') throw new Error('workspace-test-cluster-mismatch')
    const lock = await client.query<{ acquired: boolean }>('SELECT pg_try_advisory_lock($1::integer, $2::integer) AS acquired', [116223, 43301])
    if (lock.rows[0]?.acquired !== true) throw new Error('workspace-test-owner-busy')
    if (options.initialize === true) {
      await client.query(`CREATE TABLE IF NOT EXISTS workspace_test_records (
        kind text NOT NULL, key text COLLATE "C" NOT NULL, revision bigint NOT NULL,
        value jsonb NOT NULL, condition text NOT NULL, writer text NOT NULL, deleted boolean NOT NULL,
        PRIMARY KEY (kind, key)
      )`)
    }
    await client.query('SELECT kind,key,revision,value,condition,writer,deleted FROM workspace_test_records LIMIT 0')
    const pid = await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')
    const backendPid = pid.rows[0]?.pid
    if (!Number.isSafeInteger(backendPid) || backendPid === undefined) throw new Error('workspace-test-owner-pid-unavailable')
    const owner = randomUUID()
    let claimed = false
    let pending: Promise<void> = Promise.resolve()
    let closing: Promise<void> | undefined
    // A single session serializes whole logical operations, not only individual statements.
    const run = <T>(work: () => Promise<T>): Promise<T> => {
      const result = pending.then(async () => {
        if (!live) throw new Error('workspace-test-owner-lost')
        return work()
      })
      pending = result.then(() => undefined, () => undefined)
      return result
    }
    const requireOwner = (value: string): void => { if (!claimed || value !== owner) throw new Error('workspace-test-owner-fenced') }
    const storage: PluginStorage = {
      installationSlots: {
        session: () => run(async () => {
          if (!claimed) throw new Error('workspace-test-writer-not-claimed')
          await client.query('SELECT 1')
          return { owner, exclusive: true as const }
        }),
        claim: () => run(async () => {
          if (claimed) throw new Error('workspace-test-writer-already-claimed')
          await client.query('SELECT 1')
          claimed = true
          return owner
        }),
        // Closing fences the complete old facet before the session lock is released.
        release: async value => { if (claimed && value === owner) await close() },
        observe: (key, value, vacant) => run(async () => {
          requireOwner(value)
          const condition = randomUUID()
          const result = await client.query<Row>(`INSERT INTO workspace_test_records (kind,key,revision,value,condition,writer,deleted)
            VALUES ('installation',$1,0,$2::jsonb,$3,$4,false)
            ON CONFLICT (kind,key) DO UPDATE SET writer=EXCLUDED.writer,
              condition=CASE WHEN workspace_test_records.writer=EXCLUDED.writer THEN workspace_test_records.condition ELSE EXCLUDED.condition END
            WHERE workspace_test_records.deleted=false
            RETURNING key,revision,value,condition`, [key, encoded(vacant), condition, owner])
          const row = result.rows[0]
          if (row === undefined) throw new Error('workspace-test-slot-unavailable')
          return { ...stored(row), condition: row.condition }
        }),
        compare: ({ key, owner: value, condition, value: next }) => run(async () => {
          if (!claimed || value !== owner) return { saved: false as const }
          const token = randomUUID()
          const result = await client.query<Row>(`UPDATE workspace_test_records SET revision=revision+1, value=$1::jsonb, condition=$2
            WHERE kind='installation' AND key=$3 AND writer=$4 AND condition=$5 AND deleted=false
            RETURNING key,revision,value,condition`, [encoded(next), token, key, owner, condition])
          const row = result.rows[0]
          return row === undefined ? { saved: false as const } : { saved: true as const, revision: revision(row.revision), condition: row.condition }
        }),
      },
      read: (kind, key) => run(async () => {
        const result = await client.query<Row>('SELECT key,revision,value,condition FROM workspace_test_records WHERE kind=$1 AND key=$2 AND deleted=false', [kind, key])
        return result.rows[0] === undefined ? undefined : stored(result.rows[0])
      }),
      list: (kind, range) => run(async () => {
        const result = await client.query<Row>('SELECT key,revision,value,condition FROM workspace_test_records WHERE kind=$1 AND key >= $2 AND key < $3 AND deleted=false ORDER BY key', [kind, range.from, range.to])
        return result.rows.map(stored)
      }),
      save: ({ kind, key, value, expected }) => run(async () => {
        const condition = randomUUID()
        const result = expected === 'absent'
          ? await client.query<Row>(`INSERT INTO workspace_test_records (kind,key,revision,value,condition,writer,deleted)
              VALUES ($1,$2,1,$3::jsonb,$4,$5,false)
              ON CONFLICT (kind,key) DO UPDATE SET revision=workspace_test_records.revision+1,
                value=EXCLUDED.value,condition=EXCLUDED.condition,writer=EXCLUDED.writer,deleted=false
              WHERE workspace_test_records.deleted=true RETURNING key,revision,value,condition`, [kind, key, encoded(value), condition, owner])
          : await client.query<Row>(`UPDATE workspace_test_records SET revision=revision+1,value=$1::jsonb,condition=$2
              WHERE kind=$3 AND key=$4 AND revision=$5 AND deleted=false RETURNING key,revision,value,condition`,
            [encoded(value), condition, kind, key, expected])
        const row = result.rows[0]
        return row === undefined ? { saved: false as const } : { saved: true as const, revision: revision(row.revision) }
      }),
      remove: (kind, key, expected) => run(async () => {
        const result = await client.query(`UPDATE workspace_test_records SET revision=revision+1,value='null'::jsonb,deleted=true,condition=$1
          WHERE kind=$2 AND key=$3 AND revision=$4 AND deleted=false RETURNING key`, [randomUUID(), kind, key, expected])
        return result.rows.length === 1
      }),
    }
    const reset = () => run(async () => { await client.query('TRUNCATE workspace_test_records') })
    const holdForTest = (seconds: number) => run(async () => {
      if (!Number.isInteger(seconds) || seconds < 1 || seconds > 15) throw new Error('workspace-test-hold-invalid')
      await client.query('SELECT pg_sleep($1)', [seconds])
    })
    const close = () => {
      if (closing !== undefined) return closing
      live = false
      closing = (async () => { await pending; await client.end() })()
      return closing
    }
    return { storage, reset, holdForTest, backendPid, applicationName, lost, close }
  } catch (error) {
    live = false
    try { await client.end() } catch (closeError) {
      throw new AggregateError([error, closeError], 'workspace-test-open-cleanup-failed')
    }
    throw error
  }
}
