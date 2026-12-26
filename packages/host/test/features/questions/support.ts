import { canonicalJson } from "@extension-foundation/core"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import { GrantsContract } from "../../../src/features/grants/composition/grants.contracts.ts"
import { grantsGroup } from "../../../src/features/grants/composition/grants.group.ts"
import type { GrantsPorts } from "../../../src/features/grants/composition/grants.module.ts"
import type { Grants } from "../../../src/features/grants/contracts/grants.ts"
import { HistoryContract } from "../../../src/features/history/composition/history.contracts.ts"
import type { History } from "../../../src/features/history/contracts/history.ts"
import { PluginStorageContract } from "../../../src/features/installations/composition/installations.contracts.ts"
import { StorageFailed } from "../../../src/features/installations/contracts/errors.ts"
import type { PluginStorage } from "../../../src/features/installations/contracts/storage.ts"
import { QuestionsContract } from "../../../src/features/questions/composition/questions.contracts.ts"
import { questionsGroup } from "../../../src/features/questions/composition/questions.group.ts"
import type { QuestionsPorts } from "../../../src/features/questions/composition/questions.module.ts"
import type { Question, Questions } from "../../../src/features/questions/contracts/questions.ts"
import { RightsContract } from "../../../src/features/rights/composition/rights.contracts.ts"
import type { Rights } from "../../../src/features/rights/contracts/rights.ts"

type Ports = QuestionsPorts & GrantsPorts

export interface Neighbours {
  readonly storage: PluginStorage
  readonly rights: Rights
  readonly history: History
}

const declaration = (name: string, contract: typeof PluginStorageContract | typeof RightsContract | typeof HistoryContract) =>
  declareModule({
    moduleId: `extension-foundation/host/${name}`,
    implementationId: `extension-foundation/host/${name}/memory`,
    owner: { authority: "extension-foundation", path: ["host"] },
    provides: [contract.provide()],
    slots: [],
  })

export const storageDeclaration = declaration("storage", PluginStorageContract)
export const rightsDeclaration = declaration("rights", RightsContract)
export const historyDeclaration = declaration("history", HistoryContract)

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
  const root = implement<Ports>()(rootDeclaration, (dependencies) => Effect.succeed({ instance: dependencies, capabilities: {} }))
  return effectFor<Ports>().prepare({
    profileId: "extension-foundation/host/questions/test",
    modules: [storage, rights, history, group("extension-foundation/host/test", [grantsGroup, questionsGroup, root])],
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
    activities: () => Effect.succeed([]),
  }
  const failing: PluginStorage = {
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
