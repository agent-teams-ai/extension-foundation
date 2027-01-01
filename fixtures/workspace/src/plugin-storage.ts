import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto'
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve, relative, sep, isAbsolute } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Client, type ClientConfig } from 'pg'
import { isBadPackagePath } from '@extension-foundation/core'
import type { Json, PackageContents } from '@extension-foundation/core'
import { pluginResourceLimit, snapshotPackage, validateResourceTuple, verifiedResource } from '@extension-foundation/host'
import type { HistoryLine, PluginFiles, PluginHistory, PluginStorage, SecretStore, StoredRecord } from '@extension-foundation/host'
import { createMemoryHistory } from '@extension-foundation/host/testing'
import { importVerifiedWorkspaceFile } from './verified-loader.ts'
import { workspaceData, type WorkspaceData } from './application-data.ts'

/** A disposable TEST database only. This is not a production adapter or an E1 Host. */
export interface WorkspaceStorage {
  readonly storage: PluginStorage
  readonly applicationData: WorkspaceData
  readonly history: PluginHistory
  readonly files: PluginFiles
  /** Present only when the disposable runner injects its private TEST key. */
  readonly secrets?: SecretStore
  /** Caller must have closed the Host and settled its work before invoking this. */
  readonly cleanupExecution: () => Promise<void>
  /** Only the test runner may empty its own disposable database. */
  readonly reset: () => Promise<void>
  /** Bounded diagnostic used only to interrupt an actual active database query. */
  readonly holdForTest: (seconds: number) => Promise<void>
  /** TEST cluster identity read from this physical PostgreSQL session. */
  readonly clusterIdentity: string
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
export async function openWorkspaceStorage(config: ClientConfig, options: { readonly dataDirectory: string; readonly initialize?: boolean; readonly secretKeyFile?: string }): Promise<WorkspaceStorage> {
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
  let testKey: Buffer | undefined
  try {
    await client.connect()
    const cluster = await client.query<{ data: string; listen: string }>("SELECT current_setting('data_directory') AS data, current_setting('listen_addresses') AS listen")
    if (await realpath(cluster.rows[0]?.data ?? '') !== dataDirectory || cluster.rows[0]?.listen !== '') throw new Error('workspace-test-cluster-mismatch')
    const clusterId = await client.query<{ system_id: string; database_name: string }>(
      'SELECT system_identifier::text AS system_id, current_database() AS database_name FROM pg_control_system()')
    const systemId = clusterId.rows[0]?.system_id
    if (systemId === undefined || !/^[0-9]+$/.test(systemId) || clusterId.rows[0]?.database_name !== config.database) throw new Error('workspace-test-cluster-identity-unavailable')
    const clusterIdentity = `${systemId}:${clusterId.rows[0].database_name}`
    const lock = await client.query<{ acquired: boolean }>('SELECT pg_try_advisory_lock($1::integer, $2::integer) AS acquired', [116223, 43301])
    if (lock.rows[0]?.acquired !== true) throw new Error('workspace-test-owner-busy')
    if (options.initialize === true) {
      await client.query(`CREATE TABLE IF NOT EXISTS workspace_test_records (
        kind text NOT NULL, key text COLLATE "C" NOT NULL, revision bigint NOT NULL,
        value jsonb NOT NULL, condition text NOT NULL, writer text NOT NULL, deleted boolean NOT NULL,
        PRIMARY KEY (kind, key)
      )`)
    }
    if (options.initialize === true) {
      await client.query(`CREATE TABLE IF NOT EXISTS workspace_test_history (
        seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        id text COLLATE "C" NOT NULL UNIQUE, area text COLLATE "C" NOT NULL, line jsonb NOT NULL, deleted boolean NOT NULL DEFAULT false
      )`)
    }
    await client.query('SELECT kind,key,revision,value,condition,writer,deleted FROM workspace_test_records LIMIT 0')
    await client.query('SELECT seq,id,area,line,deleted FROM workspace_test_history LIMIT 0')
    if (options.initialize === true) {
      await client.query(`CREATE TABLE IF NOT EXISTS workspace_test_package (
        digest text COLLATE "C" PRIMARY KEY, manifest jsonb NOT NULL
      )`)
      await client.query(`CREATE TABLE IF NOT EXISTS workspace_test_resource (
        digest text COLLATE "C" NOT NULL REFERENCES workspace_test_package(digest) ON DELETE CASCADE,
        path text COLLATE "C" NOT NULL, file_digest text NOT NULL, size bigint NOT NULL, bytes bytea NOT NULL,
        PRIMARY KEY (digest,path)
      )`)
    }
    await client.query('SELECT digest,manifest FROM workspace_test_package LIMIT 0')
    await client.query('SELECT digest,path,file_digest,size,bytes FROM workspace_test_resource LIMIT 0')
    if (options.initialize === true) {
      await client.query(`CREATE TABLE IF NOT EXISTS workspace_test_member (
        area text COLLATE "C" NOT NULL, person text COLLATE "C" NOT NULL, manager boolean NOT NULL, PRIMARY KEY (area,person))`)
      await client.query(`CREATE TABLE IF NOT EXISTS workspace_test_access (
        area text COLLATE "C" NOT NULL, project text COLLATE "C" NOT NULL, person text COLLATE "C" NOT NULL,
        revision bigint NOT NULL, visible boolean NOT NULL, writable boolean NOT NULL DEFAULT true, PRIMARY KEY (area,project,person),
        FOREIGN KEY (area,person) REFERENCES workspace_test_member(area,person))`)
      await client.query(`CREATE TABLE IF NOT EXISTS workspace_test_task (
        area text COLLATE "C" NOT NULL, id text COLLATE "C" NOT NULL, project text COLLATE "C" NOT NULL,
        title text NOT NULL, PRIMARY KEY (area,id))`)
    }
    await client.query('SELECT area,person,manager FROM workspace_test_member LIMIT 0')
    await client.query('SELECT area,project,person,revision,visible,writable FROM workspace_test_access LIMIT 0')
    await client.query('SELECT area,id,project,title FROM workspace_test_task LIMIT 0')
    if (options.initialize === true) await client.query(`CREATE TABLE IF NOT EXISTS workspace_test_secret (
      ref text COLLATE "C" PRIMARY KEY, sealed bytea
    )`)
    await client.query('SELECT ref,sealed FROM workspace_test_secret LIMIT 0')
    if (options.secretKeyFile !== undefined) {
      const metadata = await lstat(options.secretKeyFile)
      if (!metadata.isFile() || (metadata.mode & 0o7777) !== 0o600 || metadata.uid !== process.getuid?.()) throw new Error('workspace-test-secret-key-permissions')
      if (await realpath(options.secretKeyFile) !== join(dirname(dataDirectory), 'workspace-test.key')) throw new Error('workspace-test-secret-key-path')
      testKey = await readFile(options.secretKeyFile)
      if (testKey.length !== 32) throw new Error('workspace-test-secret-key-size')
    }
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
    // The same owner queue protects both ports; no second connection or lifetime.
    const loadedHistory = async (area: string) => {
      const rows = await client.query<{ id: string; line: HistoryLine }>(
        'SELECT id,line FROM workspace_test_history WHERE area=$1 AND deleted=false ORDER BY seq', [area])
      const memory = createMemoryHistory()
      for (const row of rows.rows) await memory.append(row.line)
      return { memory, ids: rows.rows.map(row => row.id) }
    }
    const history: PluginHistory = {
      append: line => {
        const snapshot = structuredClone(line)
        return run(async () => {
          await client.query('INSERT INTO workspace_test_history (id,area,line) VALUES ($1,$2,$3::jsonb) ON CONFLICT (id) DO NOTHING',
            [snapshot.id, snapshot.area, JSON.stringify(snapshot)])
        })
      },
      query: (filter, limit) => run(async () => (await loadedHistory(filter.area)).memory.query(filter, limit)),
      scan: (filter, limit) => run(async () => {
        if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error('invalid activity limit')
        const rows = await client.query<{ lines: HistoryLine[] }>(`WITH starts AS (
          SELECT s.*, row_number() OVER (PARTITION BY s.line->>'activity' ORDER BY s.seq) AS position
          FROM workspace_test_history s WHERE s.area=$1 AND s.deleted=false AND s.line->>'kind'='started'
        ) SELECT (SELECT jsonb_agg(f.line ORDER BY f.seq) FROM workspace_test_history f
          WHERE f.area=s.area AND f.deleted=false AND f.line->>'kind' IN ('started','finished')
            AND f.line->>'activity'=s.line->>'activity') AS lines
          FROM starts s WHERE s.position=1
            AND ($2::double precision IS NULL OR (s.line->>'at')::double precision < $2)
            AND ($3::double precision IS NULL OR (s.line->>'at')::double precision < $3
              OR ((s.line->>'at')::double precision = $3 AND (s.line->>'activity') COLLATE "C" < ($4::text) COLLATE "C"))
          ORDER BY (s.line->>'at')::double precision DESC, (s.line->>'activity') COLLATE "C" DESC LIMIT $5`,
        [filter.area, filter.before ?? null, filter.cursor?.at ?? null, filter.cursor?.id ?? null, limit + 1])
        const memory = createMemoryHistory()
        for (const row of rows.rows) for (const line of row.lines) await memory.append(line)
        return memory.scan(filter, limit)
      }),
      prune: rule => run(async () => {
        const { memory, ids } = await loadedHistory(rule.area)
        await memory.prune(rule)
        const kept = new Set((await memory.query({ area: rule.area }, Number.MAX_SAFE_INTEGER)).map(line => line.id))
        const remove = ids.filter(id => !kept.has(id))
        if (remove.length > 0) await client.query("UPDATE workspace_test_history SET deleted=true,line='null'::jsonb WHERE area=$1 AND id=ANY($2::text[])", [rule.area, remove])
      }),
    }
    // Only this session uses this directory; no later owner reuses a path.
    const executionRoot = join(dirname(dataDirectory), 'workspace-execution', randomUUID())
    const inside = (directory: string, path: string): string => {
      if (isBadPackagePath(path)) throw new TypeError('not a plugin file')
      const local = relative(directory, resolve(directory, path))
      if (local === '' || local === '..' || local.startsWith('..' + sep) || isAbsolute(local)) throw new TypeError('not a plugin file')
      return join(directory, local)
    }
    const files: PluginFiles = {
      put: async contents => {
        const snapshot = snapshotPackage(contents)
        return run(async () => {
          await client.query('BEGIN')
          try {
            await client.query('INSERT INTO workspace_test_package (digest,manifest) VALUES ($1,$2::jsonb) ON CONFLICT (digest) DO UPDATE SET manifest=EXCLUDED.manifest',
              [snapshot.digest, JSON.stringify(snapshot.manifest)])
            await client.query('DELETE FROM workspace_test_resource WHERE digest=$1', [snapshot.digest])
            for (const file of snapshot.manifest.files) {
              await client.query('INSERT INTO workspace_test_resource (digest,path,file_digest,size,bytes) VALUES ($1,$2,$3,$4,$5)',
                [snapshot.digest, file.path, file.digest, file.size, Buffer.from(snapshot.files.get(file.path)!)])
            }
            await client.query('COMMIT')
          } catch (error) {
            try { await client.query('ROLLBACK') } catch { /* disconnected session already revoked its transaction */ }
            throw error
          }
        })
      },
      read: async (file, signal) => {
        const request = { ...file }
        validateResourceTuple(request, signal)
        return run(async () => {
          const row = await client.query<{ bytes: Uint8Array }>(`SELECT f.bytes FROM workspace_test_resource f
            JOIN workspace_test_package p ON p.digest=f.digest WHERE f.digest=$1 AND f.path=$2 AND f.file_digest=$3
            AND f.size=$4 AND octet_length(f.bytes)=$4 AND f.size <= $5`,
          [request.packageDigest, request.path, request.fileDigest, request.size, pluginResourceLimit])
          return verifiedResource(request, row.rows[0]?.bytes, signal)
        })
      },
      load: (digest, path) => run(async () => {
        if (!/^sha256:[0-9a-f]{64}$/.test(digest) || isBadPackagePath(path)) throw new TypeError('invalid plugin file')
        const selected = await client.query<{ manifest: PackageContents['manifest'] }>('SELECT manifest FROM workspace_test_package WHERE digest=$1', [digest])
        if (selected.rows[0] === undefined) throw new Error('workspace-test-package-unavailable')
        const rows = await client.query<{ path: string; bytes: Uint8Array }>('SELECT path,bytes FROM workspace_test_resource WHERE digest=$1 ORDER BY path', [digest])
        const snapshot = snapshotPackage({ digest, manifest: selected.rows[0].manifest,
          files: new Map(rows.rows.map(row => [row.path, row.bytes])) })
        if (!snapshot.files.has(path)) throw new Error('workspace-test-package-unavailable')
        await mkdir(executionRoot, { recursive: true })
        const directory = await mkdtemp(join(executionRoot, 'load-'))
        const moduleRoot = join(directory, 'content')
        for (const [name, bytes] of snapshot.files) {
          const target = inside(moduleRoot, name)
          await mkdir(dirname(target), { recursive: true })
          await writeFile(target, bytes)
        }
        await writeFile(join(directory, 'package.json'), JSON.stringify({ type: 'module' }))
        if (!live) throw new Error('workspace-test-owner-lost')
        const module = await importVerifiedWorkspaceFile(pathToFileURL(inside(moduleRoot, path)).href)
        if (!live) throw new Error('workspace-test-owner-lost')
        return module
      }),
      remove: digest => run(async () => {
        if (!/^sha256:[0-9a-f]{64}$/.test(digest)) throw new TypeError('invalid plugin digest')
        await client.query('DELETE FROM workspace_test_package WHERE digest=$1', [digest])
      }),
    }
    const cleanupExecution = async () => {
      if (live) throw new Error('workspace-test-owner-still-live')
      await pending
      await rm(executionRoot, { recursive: true, force: true })
    }
    const applicationData = workspaceData(client, run, () => !claimed, () => live)
    const key = testKey
    const secrets: SecretStore | undefined = key === undefined ? undefined : {
      put: (ref, value) => run(async () => {
        const iv = randomBytes(12)
        const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(ref))
        const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
        const sealed = Buffer.concat([iv, cipher.getAuthTag(), encrypted])
        await client.query('INSERT INTO workspace_test_secret (ref,sealed) VALUES ($1,$2) ON CONFLICT (ref) DO NOTHING', [ref, sealed])
      }),
      get: ref => run(async () => {
        const result = await client.query<{ sealed: Buffer | null }>('SELECT sealed FROM workspace_test_secret WHERE ref=$1', [ref])
        const sealed = result.rows[0]?.sealed
        if (sealed === undefined || sealed === null) return undefined
        const decipher = createDecipheriv('aes-256-gcm', key, sealed.subarray(0, 12), { authTagLength: 16 })
          .setAAD(Buffer.from(ref)).setAuthTag(sealed.subarray(12, 28))
        return Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]).toString('utf8')
      }),
      remove: (ref, completion) => run(async () => {
        if (completion === 'settled') await client.query('DELETE FROM workspace_test_secret WHERE ref=$1', [ref])
        else await client.query('INSERT INTO workspace_test_secret (ref,sealed) VALUES ($1,NULL) ON CONFLICT (ref) DO UPDATE SET sealed=NULL', [ref])
      }),
    }
    const reset = () => run(async () => { await client.query('TRUNCATE workspace_test_records,workspace_test_history,workspace_test_package,workspace_test_resource,workspace_test_secret RESTART IDENTITY') })
    const holdForTest = (seconds: number) => run(async () => {
      if (!Number.isInteger(seconds) || seconds < 1 || seconds > 15) throw new Error('workspace-test-hold-invalid')
      await client.query('SELECT pg_sleep($1)', [seconds])
    })
    const close = () => {
      if (closing !== undefined) return closing
      live = false
      closing = (async () => { await pending; try { await client.end() } finally { key?.fill(0) } })()
      return closing
    }
    return { storage, history, files, applicationData, clusterIdentity, ...(secrets === undefined ? {} : { secrets }), cleanupExecution, reset, holdForTest, backendPid, applicationName, lost, close }
  } catch (error) {
    live = false
    testKey?.fill(0)
    try { await client.end() } catch (closeError) {
      throw new AggregateError([error, closeError], 'workspace-test-open-cleanup-failed')
    }
    throw error
  }
}
