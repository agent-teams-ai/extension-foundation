import type { Json } from '@extension-foundation/core'
import type { Capabilities, CapabilityInfo, ObjectId, Rights, Subject } from '@extension-foundation/host'
import type { WorkspaceData } from './application-data.ts'

/** Bind these to the actual app/History descriptors and their owner-supplied validators. */
export interface WorkspaceContracts {
  readonly readProject: CapabilityInfo
  readonly createTask: CapabilityInfo
  readonly readHistory: CapabilityInfo
  readonly projectObject: (object: ObjectId) => string | undefined
  readonly projectInput: (input: Json) => string
  readonly taskInput: (input: Json) => { readonly project: string; readonly title: string }
  readonly historyInput: (input: Json) => string
  readonly historyForbidden: () => Json
  readonly permittedActions: readonly string[]
  readonly writeActions: readonly string[]
}
/** Each area receives its own actual GM Projects owner, not a synthetic History implementation. */
export interface WorkspaceProjectOwner {
  readonly read: (project: string, signal: AbortSignal) => Promise<{ readonly name: string } | undefined>
  readonly readHistory: (project: string, signal: AbortSignal) => Promise<Json>
}

export function workspacePolicy(data: WorkspaceData, contracts: WorkspaceContracts,
  projects: ReadonlyMap<string, WorkspaceProjectOwner>): { readonly rights: Rights; readonly capabilities: Capabilities } {
  const person = (subject: Subject): string | undefined => subject.kind === 'person' ? subject.id : undefined
  const allowed = new Set([contracts.readProject.id, contracts.createTask.id, contracts.readHistory.id, ...contracts.permittedActions])
  const rights: Rights = {
    may: async (subject, area, questions) => {
      const id = person(subject)
      const member = id === undefined ? undefined : await data.membership(area, id)
      return Promise.all(questions.map(async question => {
        if (id === undefined || member === undefined) return false
        if (question.action === 'host/manage') return member.manager
        if (!allowed.has(question.action)) return false
        if (question.object === undefined) return !contracts.writeActions.includes(question.action)
        const project = contracts.projectObject(question.object)
        if (project === undefined || await data.projectAccess(area, id, project) === undefined) return false
        return !contracts.writeActions.includes(question.action) || await data.canWrite(area, id, project)
      }))
    },
    containers: async () => [],
    background: async () => undefined,
  }
  const capabilities: Capabilities = {
    list: () => [contracts.readProject, contracts.createTask, contracts.readHistory],
    run: async (id, input, origin) => {
      const actor = person(origin.subject)
      const owner = projects.get(origin.area)
      const history = id === contracts.readHistory.id
      const reject = (): Json => { if (history) return contracts.historyForbidden(); throw new Error('workspace-test-forbidden') }
      if (actor === undefined || owner === undefined || origin.signal.aborted) return reject()
      const parsed = id === contracts.readProject.id ? { project: contracts.projectInput(input) }
        : id === contracts.readHistory.id ? { project: contracts.historyInput(input) }
          : id === contracts.createTask.id ? contracts.taskInput(input) : undefined
      if (parsed === undefined) throw new Error('workspace-test-unknown-capability')
      const revision = await data.projectAccess(origin.area, actor, parsed.project)
      if (revision === undefined || origin.signal.aborted || !data.current(origin.area, actor, parsed.project, revision)) return reject()
      let output: Json
      if (id === contracts.createTask.id && 'title' in parsed) {
        const result = await data.createTask(origin.area, actor, parsed.project, parsed.title, origin.signal)
        if (result === undefined) return reject()
        // The atomic guarded insert already committed; preserve its confirmed result.
        return result
      } else if (history) output = await owner.readHistory(parsed.project, origin.signal)
      else {
        const value = await owner.read(parsed.project, origin.signal)
        if (value === undefined) throw new Error('workspace-test-project-not-found')
        output = value
      }
      // A held read may not be delivered after revoke or a replacement grant.
      const current = await data.projectAccess(origin.area, actor, parsed.project)
      if (origin.signal.aborted || current !== revision || !data.current(origin.area, actor, parsed.project, revision)) return reject()
      return output
    },
  }
  return { rights, capabilities }
}
