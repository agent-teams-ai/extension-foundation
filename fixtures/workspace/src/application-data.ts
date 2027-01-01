import { randomUUID } from 'node:crypto'
import type { Client } from 'pg'

/** Product-owned TEST data. Project names and History remain owned by GM Projects. */
export interface WorkspaceData {
  readonly seed: (input: { readonly members: readonly { readonly area: string; readonly person: string; readonly manager: boolean }[];
    readonly access: readonly { readonly area: string; readonly project: string; readonly person: string }[] }) => Promise<void>
  readonly membership: (area: string, person: string) => Promise<{ readonly manager: boolean } | undefined>
  readonly projectAccess: (area: string, person: string, project: string) => Promise<string | undefined>
  readonly current: (area: string, person: string, project: string, token: string) => boolean
  readonly canWrite: (area: string, person: string, project: string) => Promise<boolean>
  /** Obtained only after an actual area-manager membership check. */
  readonly manageProjects: (area: string, manager: string) => Promise<{
    readonly revoke: (person: string, project: string) => Promise<boolean>
    readonly grant: (person: string, project: string) => Promise<boolean>
    readonly denyWrite: (person: string, project: string) => Promise<boolean>
    readonly restoreWrite: (person: string, project: string) => Promise<boolean>
  } | undefined>
  readonly listTasks: (area: string, person: string, project: string) => Promise<readonly { readonly id: string; readonly title: string }[]>
  readonly createTask: (area: string, person: string, project: string, title: string, signal: AbortSignal) => Promise<{ readonly id: string; readonly title: string } | undefined>
}
type Run = <T>(work: () => Promise<T>) => Promise<T>
type Admission = { readonly revision: string; readonly token: string } | { readonly pending: symbol }

/** All operations share the Host's physical session and its exclusive owner queue. */
export function workspaceData(client: Client, run: Run, canSeed: () => boolean, isLive: () => boolean): WorkspaceData {
  const admissions = new Map<string, Admission>()
  const key = (area: string, person: string, project: string) => JSON.stringify([area, person, project])
  return {
    seed: input => run(async () => {
      if (!canSeed() || input.members.length === 0) throw new Error('workspace-test-seed-not-allowed')
      await client.query('BEGIN')
      try {
        const current = await client.query<{ count: string }>('SELECT count(*) AS count FROM workspace_test_member')
        if (current.rows[0]?.count !== '0') throw new Error('workspace-test-already-seeded')
        for (const member of input.members) await client.query('INSERT INTO workspace_test_member (area,person,manager) VALUES ($1,$2,$3)', [member.area, member.person, member.manager])
        for (const access of input.access) await client.query('INSERT INTO workspace_test_access (area,project,person,revision,visible) VALUES ($1,$2,$3,1,true)', [access.area, access.project, access.person])
        await client.query('COMMIT')
      } catch (error) {
        try { await client.query('ROLLBACK') } catch { /* lost session already rolled back */ }
        throw error
      }
    }),
    membership: (area, person) => run(async () => {
      const result = await client.query<{ manager: boolean }>('SELECT manager FROM workspace_test_member WHERE area=$1 AND person=$2', [area, person])
      return result.rows[0]
    }),
    projectAccess: (area, person, project) => run(async () => {
      const id = key(area, person, project)
      const result = await client.query<{ revision: string }>(`SELECT a.revision FROM workspace_test_access a
        JOIN workspace_test_member m ON m.area=a.area AND m.person=a.person
        WHERE a.area=$1 AND a.person=$2 AND a.project=$3 AND a.visible=true`, [area, person, project])
      const previous = admissions.get(id)
      if (previous !== undefined && 'pending' in previous) return undefined
      const revision = result.rows[0]?.revision
      if (revision === undefined) { admissions.delete(id); return undefined }
      if (previous !== undefined && previous.revision === revision) return previous.token
      const token = randomUUID()
      admissions.set(id, { revision, token })
      return token
    }),
    current: (area, person, project, token) => {
      const current = admissions.get(key(area, person, project))
      return isLive() && current !== undefined && 'token' in current && current.token === token
    },
    canWrite: (area, person, project) => run(async () => {
      const result = await client.query(`SELECT 1 FROM workspace_test_access a
        JOIN workspace_test_member m ON m.area=a.area AND m.person=a.person
        WHERE a.area=$1 AND a.person=$2 AND a.project=$3 AND a.visible=true AND a.writable=true`, [area, person, project])
      return result.rows.length === 1
    }),
    manageProjects: (area, manager) => run(async () => {
      const result = await client.query<{ manager: boolean }>('SELECT manager FROM workspace_test_member WHERE area=$1 AND person=$2', [area, manager])
      if (result.rows[0]?.manager !== true) return undefined
      const change = (person: string, project: string, visible: boolean): Promise<boolean> => {
        const id = key(area, person, project)
        const fence: Admission = { pending: Symbol() }
        // Invalidate old view tokens synchronously, before the database operation is queued.
        admissions.set(id, fence)
        return run(async () => {
          try {
            const updated = await client.query(`UPDATE workspace_test_access SET visible=$5,revision=revision+1
              WHERE area=$1 AND person=$2 AND project=$3 AND visible<>$5 AND EXISTS
                (SELECT 1 FROM workspace_test_member WHERE area=$1 AND person=$4 AND manager=true) RETURNING revision`,
            [area, person, project, manager, visible])
            return updated.rows.length === 1
          } finally {
            // Any subsequent explicit admission creates a fresh token, including after an uncertain failure.
            if (admissions.get(id) === fence) admissions.delete(id)
          }
        })
      }
      const changeWrite = (person: string, project: string, writable: boolean) => run(async () => {
        const updated = await client.query(`UPDATE workspace_test_access SET writable=$5
          WHERE area=$1 AND person=$2 AND project=$3 AND writable<>$5 AND EXISTS
            (SELECT 1 FROM workspace_test_member WHERE area=$1 AND person=$4 AND manager=true) RETURNING writable`,
        [area, person, project, manager, writable])
        return updated.rows.length === 1
      })
      return { revoke: (person, project) => change(person, project, false), grant: (person, project) => change(person, project, true),
        denyWrite: (person, project) => changeWrite(person, project, false), restoreWrite: (person, project) => changeWrite(person, project, true) }
    }),
    listTasks: (area, person, project) => run(async () => {
      const result = await client.query<{ id: string; title: string }>(`SELECT t.id,t.title FROM workspace_test_task t
        WHERE t.area=$1 AND t.project=$3 AND EXISTS (SELECT 1 FROM workspace_test_access a
          JOIN workspace_test_member m ON m.area=a.area AND m.person=a.person
          WHERE a.area=$1 AND a.person=$2 AND a.project=$3 AND a.visible=true) ORDER BY t.id`, [area, person, project])
      return result.rows
    }),
    createTask: (area, person, project, title, signal) => run(async () => {
      if (signal.aborted) throw signal.reason
      const id = randomUUID()
      const result = await client.query<{ id: string; title: string }>(`INSERT INTO workspace_test_task (area,id,project,title)
        SELECT $1,$2,$3,$4 WHERE EXISTS (SELECT 1 FROM workspace_test_access a
          JOIN workspace_test_member m ON m.area=a.area AND m.person=a.person
          WHERE a.area=$1 AND a.person=$5 AND a.project=$3 AND a.visible=true AND a.writable=true)
        RETURNING id,title`, [area, id, project, title, person])
      return result.rows[0]
    }),
  }
}
