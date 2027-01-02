import { canonicalJson } from "@extension-foundation/core"
import type { Json, NeedUse } from "@extension-foundation/core"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { sha256 } from "../../../src/features/access/adapters/sha256.ts"
import {
  AccessContract, CapabilitiesContract, DiagnosticsContract, GrantsContract, PluginSettingsContract,
  QuestionsContract, RightsContract,
} from "../../../src/features/access/composition/access.contracts.ts"
import type { AccessDecisionPorts } from "../../../src/features/access/composition/access.contracts.ts"
import { accessGroup } from "../../../src/features/access/composition/access.group.ts"
import type { Access, AccessFacts, AccessRequest, CapabilityInfo, ContributionFacts, Decision, TargetFacts } from "../../../src/features/access/index.ts"
import type { DiagnosticEntry, Diagnostics } from "../../../src/features/diagnostics/index.ts"
import type { Grant, Grants } from "../../../src/features/grants/index.ts"
import type { ObjectId, Subject } from "../../../src/features/installations/index.ts"
import type { Question, Questions } from "../../../src/features/questions/index.ts"
import type { Rights, RightsQuestion } from "../../../src/features/rights/index.ts"
import type { PluginSettings } from "../../../src/features/settings/index.ts"

export const plugin = "acme/notes"
export const contribution = "acme/notes/main"
export const person: Subject = { kind: "person", id: "ann" }
export const project = (id: string): ObjectId => ({ type: "project", id: [id] })
export const team = (id: string): ObjectId => ({ type: "team", id: [id] })
export const digest = (input: Json): string => sha256(canonicalJson(input))

export const read = "host/projects.read"
export const write = "host/projects.write"
export const list = "host/projects.list"
export const send = "host/mail.send"

const anyObject = { type: "object" } as const
const capability = (id: string, extra: Partial<CapabilityInfo> = {}): CapabilityInfo => ({
  id, effect: "change", input: anyObject, output: anyObject, contract: "c", importance: "ordinary",
  object: { type: "project", id: ["projectId"] }, ...extra,
})

export const limitSchema = {
  type: "object", properties: { to: { type: "string" } }, required: ["to"], additionalProperties: false,
} as const

export const capabilities: readonly CapabilityInfo[] = [
  capability(read, { effect: "read" }),
  capability(write),
  { id: list, effect: "read", input: anyObject, output: anyObject, contract: "c", importance: "ordinary", listed: true },
  { id: send, effect: "send", input: anyObject, output: anyObject, contract: "c", importance: "ordinary", only: { schema: limitSchema, required: false } },
]

export const uses = (id: string, extra: Omit<NeedUse, "id"> = {}): NeedUse => ({ id, ...extra })

export const contributionOf = (
  name: string,
  needs: readonly NeedUse[],
  extra: Partial<ContributionFacts> = {},
): ContributionFacts => ({
  caller: { plugin: name.split("/").slice(0, 2).join("/"), version: "1.0.0", contribution: name },
  action: "add", target: "host/place", uses: needs, ...extra,
})

export const operation = (id: string, extra: Partial<TargetFacts> = {}): TargetFacts => ({
  id, kind: "operation", plugin: id.split("/").slice(0, 2).join("/"), effect: "change", importance: "ordinary", needs: [], ...extra,
})

export interface Script {
  readonly capabilities?: readonly CapabilityInfo[]
  readonly grants?: readonly Grant[]
  readonly trusted?: readonly string[]
  readonly containers?: (object: ObjectId) => readonly ObjectId[]
  readonly may?: (questions: readonly RightsQuestion[]) => readonly boolean[]
  readonly settings?: { readonly [name: string]: Json }
  /** Replaces a port method: throwing, rejecting, hanging or answering badly. */
  readonly broken?: Broken
}

export interface Broken {
  readonly list?: () => never
  readonly may?: Rights["may"]
  readonly containers?: Rights["containers"]
  readonly of?: Grants["of"]
  readonly use?: Grants["use"]
  readonly ask?: Questions["ask"]
  readonly read?: PluginSettings["read"]
  readonly record?: Diagnostics["record"]
}

type Asked = Omit<Question, "id" | "revision" | "more" | "canAnswerOnce">

export const grant = (given: Partial<Grant> & Pick<Grant, "target">): Grant => ({
  id: `g-${Math.random()}`, contribution, object: "every", for: "person:ann", answer: "yes", lasts: "always",
  by: person, at: 0, ...given,
})

export const neighbours = (script: Script = {}) => {
  const seen = { asked: [] as Asked[], recorded: [] as DiagnosticEntry[], may: [] as (readonly RightsQuestion[])[], containers: 0, used: [] as string[] }
  const stored = [...(script.grants ?? [])]
  const { broken = {} } = script
  const rights: Rights = {
    may: broken.may ?? (async (_subject, _area, questions) => {
      seen.may.push(questions)
      return script.may?.(questions) ?? questions.map(() => true)
    }),
    containers: broken.containers ?? (async (_area, object) => {
      seen.containers += 1
      return script.containers?.(object) ?? []
    }),
    background: async () => undefined,
  }
  const grants: Grants = {
    changes: () => Effect.void,
    revocation: () => 0, authority: () => Object.assign(() => true, { use: () => Effect.succeed(true) }),
    of: broken.of ?? (() => Effect.succeed({ revision: 1, grants: [...stored], trusted: script.trusted ?? [] })),
    use: broken.use ?? ((_key, id, root) => Effect.sync(() => {
      seen.used.push(id)
      const index = stored.findIndex((entry) => entry.id === id)
      const found = stored[index]
      if (found === undefined || (found.root !== undefined && found.root !== root)) {
        return false
      }
      stored[index] = { ...found, root }
      return true
    })),
    add: () => Effect.die("unused"), revoke: () => Effect.die("unused"), trust: () => Effect.die("unused"),
    retireClaim: () => Effect.die("unused"), recoverClaims: () => Effect.die("unused"),
    retireRoot: () => Effect.die("unused"), recoverRoots: () => Effect.die("unused"),
    removeAll: () => Effect.die("unused"), moveObject: () => Effect.die("unused"),
  }
  const questions: Questions = {
    changes: () => Effect.void,
    ask: broken.ask ?? ((question) => Effect.sync(() => {
      seen.asked.push(question)
      return "asked" as const
    })),
    list: () => Effect.die("unused"), answer: () => Effect.die("unused"),
    removeAll: () => Effect.die("unused"), moveObject: () => Effect.die("unused"),
  }
  const settings: PluginSettings = {
    discardReuse: () => Effect.die("unused"), reuse: () => Effect.die("unused"), retire: () => Effect.die("unused"), saveAdmitted: () => Effect.die("unused"), review: () => Effect.die("unused"), saveReviewed: () => Effect.die("unused"),
    read: broken.read ?? (() => Effect.succeed(script.settings ?? {})),
    save: () => Effect.die("unused"), secret: () => Effect.die("unused"), removeAll: () => Effect.die("unused"),
  }
  const diagnostics: Diagnostics = {
    record: broken.record ?? ((_area, entry) => Effect.sync(() => void seen.recorded.push(entry))),
    list: () => Effect.succeed([]),
  }
  const application = {
    list: broken.list ?? (() => script.capabilities ?? capabilities),
    run: async () => null,
  }
  return { seen, rights, grants, questions, settings, diagnostics, capabilities: application }
}

export type Fakes = ReturnType<typeof neighbours>

const owner = { authority: "extension-foundation", path: ["host"] }
const neighbour = (name: string, provides: readonly { readonly capabilityId: string }[]) => declareModule({
  moduleId: `extension-foundation/host/${name}`,
  implementationId: `extension-foundation/host/${name}/memory`,
  owner, provides: provides as never, slots: [],
})
export const declarations = {
  rights: neighbour("rights", [RightsContract.provide()]),
  grants: neighbour("grants", [GrantsContract.provide()]),
  questions: neighbour("questions", [QuestionsContract.provide()]),
  capabilities: neighbour("capabilities", [CapabilitiesContract.provide()]),
  settings: neighbour("settings", [PluginSettingsContract.provide()]),
  diagnostics: neighbour("diagnostics", [DiagnosticsContract.provide()]),
}
const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root", implementationId: "extension-foundation/host/test-root/default",
  owner, provides: [], slots: [AccessContract.slot("access", required())],
})

export class Roots extends Context.Service<Roots, { readonly feature: { readonly access: Access } }>()("test/Roots") {}

export const prepareFeature = (fakes: Fakes, rights: Effect.Effect<void, Error> = Effect.void) => {
  const given = <Id extends string, Value>(declaration: (typeof declarations)["rights"], id: Id, value: Value, before = Effect.void as Effect.Effect<void, Error>) =>
    implement<AccessDecisionPorts>()(declaration, () =>
      Effect.map(before, () => ({ instance: value, capabilities: { [id]: value } })))
  const root = implement<AccessDecisionPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }))
  return effectFor<AccessDecisionPorts>().prepare({
    profileId: "extension-foundation/host/access/test",
    modules: [
      given(declarations.rights, RightsContract.id, fakes.rights, rights),
      given(declarations.grants, GrantsContract.id, fakes.grants),
      given(declarations.questions, QuestionsContract.id, fakes.questions),
      given(declarations.capabilities, CapabilitiesContract.id, fakes.capabilities),
      given(declarations.settings, PluginSettingsContract.id, fakes.settings),
      given(declarations.diagnostics, DiagnosticsContract.id, fakes.diagnostics),
      group("extension-foundation/host/test", [accessGroup, root]),
    ],
    roots: { feature: root },
  })
}

export const withAccess = async <A>(
  fakes: Fakes,
  program: (access: Access) => Effect.Effect<A>,
): Promise<A> => {
  const result = await prepareFeature(fakes)
  if (result.status !== "prepared") {
    throw new Error(JSON.stringify(result))
  }
  return Effect.runPromise(
    Effect.flatMap(Roots, ({ feature }) => program(feature.access)).pipe(
      Effect.provide(result.prepared.layer(Roots)),
      Effect.provide(TestClock.layer()),
    ),
  )
}

/** Runs a decision while the test clock passes the answer limit of every port. */
export const late = <A>(work: Effect.Effect<A>): Effect.Effect<A> => Effect.gen(function* () {
  const fiber = yield* Effect.forkChild(work)
  yield* TestClock.adjust("60 seconds")
  return yield* Fiber.join(fiber)
})

export const facts = (given: Partial<AccessFacts> = {}): AccessFacts => ({
  targets: [], contributions: [],
  installations: [...new Set([...(given.contributions ?? []).map(({ caller }) => caller.plugin),
    ...(given.targets ?? []).flatMap(({ needs }) => needs.map(({ caller }) => caller.plugin))])]
    .map((plugin) => ({ plugin, installationId: `test-installation:${plugin}` })),
  ...given,
})

export const request = (target: string, extra: {
  readonly input?: Json
  readonly caller?: string | null
  readonly takesPart?: true
  readonly subject?: Subject
  readonly root?: string
  readonly open?: readonly ObjectId[]
  readonly installationId?: string
} = {}): AccessRequest => {
  const name = extra.caller === undefined ? contribution : extra.caller
  return {
    area: "team", target, input: extra.input ?? { projectId: "p1" },
    cause: {
      activity: "a1", root: extra.root ?? "a1", depth: 0, deadline: 1_000_000, subject: extra.subject ?? person,
      ...(extra.open === undefined ? {} : { open: extra.open }),
    },
    ...(name === null ? {} : { caller: { plugin: name.split("/").slice(0, 2).join("/"), version: "1.0.0", contribution: name } }),
    ...(name === null ? {} : { installationId: extra.installationId ?? `test-installation:${name.split("/").slice(0, 2).join("/")}` }),
    ...(extra.takesPart === true ? { takesPart: true } : {}),
  }
}

/** `true`, or the retry of the refusal. */
export const outcome = (decision: Decision): true | "after-grant" | "never" => (decision.allowed ? true : decision.retry)
