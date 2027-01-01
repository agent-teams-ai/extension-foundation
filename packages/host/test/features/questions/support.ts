import { InstallationSessionContract } from "../../../src/features/questions/composition/questions.contracts.ts"
import { unusedInstallationSlots } from "../../../src/features/installations/testing/storage.ts"
import { canonicalJson } from "@extension-foundation/core"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import type { Grant, Grants } from "../../../src/features/grants/index.ts"
import type { History } from "../../../src/features/history/index.ts"
import { StorageFailed } from "../../../src/features/installations/index.ts"
import type { PluginKey, PluginStorage } from "../../../src/features/installations/index.ts"
import {
  GrantsContract,
  HistoryContract,
  PluginStorageContract,
  QuestionsContract,
  RightsContract,
} from "../../../src/features/questions/composition/questions.contracts.ts"
import type { QuestionsPorts } from "../../../src/features/questions/composition/questions.contracts.ts"
import { questionsGroup } from "../../../src/features/questions/composition/questions.group.ts"
import type { Question, Questions } from "../../../src/features/questions/index.ts"
import type { Rights } from "../../../src/features/rights/index.ts"

type Ports = QuestionsPorts

export interface Neighbours {
  readonly storage: PluginStorage
  readonly rights: Rights
  readonly history: History
  readonly grants: Grants
}

export const storageDeclaration = declareModule({
  moduleId: "extension-foundation/host/storage",
  implementationId: "extension-foundation/host/storage/memory",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [PluginStorageContract.provide()],
  slots: [],
})

export const rightsDeclaration = declareModule({
  moduleId: "extension-foundation/host/rights",
  implementationId: "extension-foundation/host/rights/memory",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [RightsContract.provide()],
  slots: [],
})

export const grantsDeclaration = declareModule({
  moduleId: "extension-foundation/host/grants",
  implementationId: "extension-foundation/host/grants/memory",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [GrantsContract.provide()],
  slots: [],
})

export const historyDeclaration = declareModule({
  moduleId: "extension-foundation/host/history",
  implementationId: "extension-foundation/host/history/memory",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [HistoryContract.provide()],
  slots: [],
})

const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root",
  implementationId: "extension-foundation/host/test-root/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [],
  slots: [QuestionsContract.slot("questions", required()), GrantsContract.slot("grants", required())],
})

export const prepareFeature = (neighbours: Effect.Effect<Neighbours, Error>) => {
  const storage = implement<Ports>()(storageDeclaration, () =>
    Effect.map(neighbours, ({ storage: value }) => ({ instance: value, capabilities: { [PluginStorageContract.id]: value } })),
  )
  const rights = implement<Ports>()(rightsDeclaration, () =>
    Effect.map(neighbours, ({ rights: value }) => ({ instance: value, capabilities: { [RightsContract.id]: value } })),
  )
  const history = implement<Ports>()(historyDeclaration, () =>
    Effect.map(neighbours, ({ history: value }) => ({ instance: value, capabilities: { [HistoryContract.id]: value } })),
  )
  const grants = implement<Ports>()(grantsDeclaration, () =>
    Effect.map(neighbours, ({ grants: value }) => ({ instance: value, capabilities: { [GrantsContract.id]: value } })),
  )
  const session = implement<Ports>()(declareModule({
    moduleId: "extension-foundation/host/test-session", implementationId: "extension-foundation/host/test-session/default",
    owner: { authority: "extension-foundation", path: ["host"] },
    provides: [InstallationSessionContract.provide()], slots: [],
  }), () => Effect.succeed({ instance: undefined,
    capabilities: { "extension-foundation/host/installation-session": { exclusiveOwner: Effect.succeed("test-profile") } },
  }))
  const root = implement<Ports>()(rootDeclaration, (dependencies) => Effect.succeed({ instance: dependencies, capabilities: {} }))
  return effectFor<Ports>().prepare({
    profileId: "extension-foundation/host/questions/test",
    modules: [session, storage, rights, history, grants, group("extension-foundation/host/test", [questionsGroup, root])],
    roots: { feature: root },
  })
}

export class Roots extends Context.Service<
  Roots,
  { readonly feature: { readonly questions: Questions; readonly grants: Grants } }
>()("test/Roots") {}

export const withQuestions = async <A, E>(
  neighbours: Neighbours,
  program: (feature: { readonly questions: Questions; readonly grants: Grants }) => Effect.Effect<A, E>,
): Promise<A> => {
  const result = await prepareFeature(Effect.succeed(neighbours))
  if (result.status !== "prepared") {
    throw new Error(JSON.stringify(result))
  }
  return Effect.runPromise(
    Effect.provide(Effect.flatMap(Roots, ({ feature }) => program(feature)), result.prepared.layer(Roots)),
  )
}

/** Records in memory, as JSON text, with the revision rule of the storage contract. */
export const memoryStorage = (): PluginStorage => {
  const kept = new Map<string, { readonly revision: number; readonly text: string }>()
  const revisions = new Map<string, number>()
  const at = (kind: string, key: string) => `${kind} ${key}`
  const stored = (kind: string, key: string) => {
    const found = kept.get(at(kind, key))
    return found === undefined ? undefined : { key, revision: found.revision, value: JSON.parse(found.text) }
  }
  return {
    installationSlots: unusedInstallationSlots,
    read: async (kind, key) => stored(kind, key),
    list: async (kind, { from, to }) =>
      [...kept.keys()]
        .filter((name) => name.startsWith(`${kind} `))
        .map((name) => name.slice(kind.length + 1))
        .filter((key) => key >= from && key < to)
        .toSorted()
        .flatMap((key) => stored(kind, key) ?? []),
    save: async ({ kind, key, value, expected }) => {
      const current = kept.get(at(kind, key))
      if ((current?.revision ?? "absent") !== expected) {
        return { saved: false }
      }
      const revision = (revisions.get(at(kind, key)) ?? 0) + 1
      revisions.set(at(kind, key), revision)
      kept.set(at(kind, key), { revision, text: JSON.stringify(value) })
      return { saved: true, revision }
    },
    remove: async (kind, key, expected) => kept.get(at(kind, key))?.revision === expected && kept.delete(at(kind, key)),
  }
}

/** Grants kept in memory: a known id changes nothing, as the contract says. */
const memoryGrants = (spend: () => void): Grants => {
  const held = new Map<string, readonly Grant[]>()
  const of = ({ area, plugin }: PluginKey) => held.get(`${area} ${plugin}`) ?? []
  return {
    changes: () => Effect.void,
    revocation: () => 0, authority: () => Object.assign(() => true, { use: () => Effect.succeed(true) }),
    of: (at) => Effect.sync(() => ({ revision: of(at).length, grants: of(at), trusted: [] })),
    add: (at, added) =>
      Effect.try({ try: spend, catch: (cause) => new StorageFailed({ cause }) }).pipe(
        Effect.andThen(Effect.sync(() => {
          const known = new Set(of(at).map(({ id }) => id))
          held.set(`${at.area} ${at.plugin}`, [...of(at), ...added.filter(({ id }) => !known.has(id))])
        })),
      ),
    use: () => Effect.die(new Error("unexpected use")),
    retireClaim: () => Effect.void,
    recoverClaims: () => Effect.void,
    retireRoot: () => Effect.die(new Error("unexpected retireRoot")),
    recoverRoots: () => Effect.die(new Error("unexpected recoverRoots")),
    revoke: () => Effect.die(new Error("unexpected revoke")),
    trust: () => Effect.die(new Error("unexpected trust")),
    removeAll: () => Effect.die(new Error("unexpected removeAll")),
    moveObject: () => Effect.die(new Error("unexpected moveObject")),
  }
}

/** Fails every write of the storage after the first `writes` ones, and then each history line, until `heal`. */
export const faults = (storage: PluginStorage) => {
  let left = Number.POSITIVE_INFINITY
  const spend = (): void => {
    if (left <= 0) {
      throw new Error("storage is down")
    }
    left -= 1
  }
  const lines = new Map<string, Parameters<History["decided"]>[0]>()
  const history: History = {
    start: () => Effect.void,
    finish: () => Effect.succeed({ done: [] }),
    // The id of a decision line follows from its content, so the same line twice is one.
    decided: (line) =>
      Effect.try({ try: spend, catch: (cause) => new StorageFailed({ cause }) }).pipe(
        Effect.andThen(Effect.sync(() => void lines.set(canonicalJson({ ...line, by: { ...line.by }, objects: line.objects.map((object) => ({ type: object.type, id: [...object.id] })) }), line))),
      ),
    activities: () => Effect.succeed({ activities: [], partial: false }),
  }
  const failing: PluginStorage = {
    installationSlots: storage.installationSlots,
    read: storage.read,
    list: storage.list,
    save: async (record) => {
      spend()
      return storage.save(record)
    },
    remove: async (kind, at, expected) => {
      spend()
      return storage.remove(kind, at, expected)
    },
  }
  return {
    storage: failing,
    history,
    grants: memoryGrants(spend),
    lines,
    failAfter: (writes: number) => {
      left = writes
    },
    heal: () => {
      left = Number.POSITIVE_INFINITY
    },
  }
}

/** A person with the id "boss" may manage the installation; nobody else may. */
export const rights: Rights = {
  may: async (subject, _area, questions) => questions.map(() => subject.id === "boss"),
  containers: async () => [],
  background: async () => undefined,
}

export const key = { area: "team", plugin: "acme/notes" }
export const alice = { kind: "person" as const, id: "alice" }
export const project = (id: string) => ({ type: "app/project", id: [id] })

export const asked = (over: Partial<Parameters<Questions["ask"]>[0]> = {}): Parameters<Questions["ask"]>[0] => ({
  key,
  caller: { plugin: key.plugin, version: "1.0.0", contribution: "acme/notes/sync" },
  target: "app/issues.create",
  for: "person:alice",
  effect: "change",
  importance: "ordinary",
  items: [{ object: project("x"), input: "digest-x" }],
  activity: "activity-1",
  at: 1,
  ...over,
})

export const open = (questions: Questions, area = key.area): Effect.Effect<Question, unknown> =>
  Effect.flatMap(questions.list(area), ({ items }) =>
    items.length === 1 && items[0] !== undefined ? Effect.succeed(items[0]) : Effect.fail(new Error(`${items.length} questions`)),
  )
