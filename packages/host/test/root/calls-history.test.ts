import { createMemoryLifetime } from "../../src/features/root-lifetime/testing/memory-lifetime.ts"
import { createRootLifetimeTestModule } from "../../src/features/root-lifetime/testing/feature.ts"
import assert from "node:assert/strict"
import test from "node:test"
import type { Json } from "@extension-foundation/core"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import type { AccessRequest, CapabilityInfo } from "../../src/features/access/index.ts"
import type { Calls } from "../../src/features/calls/index.ts"
import {
  AccessContract, ActionsContract, CallsContract, CapabilitiesContract,
} from "../../src/features/calls/composition/calls.contracts.ts"
import type { CallsPorts } from "../../src/features/calls/composition/calls.contracts.ts"
import { callsGroup } from "../../src/features/calls/composition/calls.group.ts"
import {
  DiagnosticsContract, InstallationsContract, PluginHistoryContract,
} from "../../src/features/history/composition/history.contracts.ts"
import type { HistoryPorts } from "../../src/features/history/composition/history.contracts.ts"
import { historyGroup } from "../../src/features/history/composition/history.group.ts"
import { createMemoryHistory } from "../../src/features/history/testing/memory-history.ts"
import type { HistoryLine, PluginHistory } from "../../src/features/history/index.ts"
import { CallFailed } from "../../src/features/plugin-instance/index.ts"
import {
  accessDeclaration, actionsDeclaration, capabilitiesDeclaration, capability, neighbours, operation, request, Roots,
} from "../features/calls/support.ts"
import type { Script } from "../features/calls/support.ts"
import {
  diagnosticsDeclaration, installationsDeclaration, storeDeclaration, world,
} from "../features/history/support.ts"

type Fakes = ReturnType<typeof neighbours>
type Ports = CallsPorts & HistoryPorts

const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root", implementationId: "extension-foundation/host/test-root/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [], slots: [CallsContract.slot("calls", required())],
})

/** `calls` over the real `history`, which keeps its lines in `kept`; the other neighbours are the fakes. */
const withCalls = async <A, E>(fakes: Fakes, program: (calls: Calls) => Effect.Effect<A, E>, kept: PluginHistory) => {
  const { installations, diagnostics } = world()
  const given = <const Id extends string, C>(id: Id, instance: C) =>
    Effect.succeed({ instance, capabilities: { [id]: instance } as { readonly [K in Id]: C } })
  const root = implement<Ports>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }))
  const result = await effectFor<Ports>().prepare({
    profileId: "extension-foundation/host/calls-history/test",
    modules: [
      createRootLifetimeTestModule(createMemoryLifetime()),
      implement<Ports>()(actionsDeclaration, () => given(ActionsContract.id, fakes.actions)),
      implement<Ports>()(accessDeclaration, () => given(AccessContract.id, fakes.access)),
      implement<Ports>()(capabilitiesDeclaration, () => given(CapabilitiesContract.id, fakes.capabilities)),
      implement<Ports>()(storeDeclaration, () => given(PluginHistoryContract.id, kept)),
      implement<Ports>()(installationsDeclaration, () => given(InstallationsContract.id, installations)),
      implement<Ports>()(diagnosticsDeclaration, () => given(DiagnosticsContract.id, diagnostics)),
      historyGroup,
      group("extension-foundation/host/test", [callsGroup, root]),
    ],
    roots: { feature: root },
  })
  if (result.status !== "prepared") {
    throw new Error(JSON.stringify(result))
  }
  return Effect.runPromise(
    Effect.flatMap(Roots, ({ feature }) => program(feature.calls)).pipe(
      Effect.provide(result.prepared.layer(Roots)),
      Effect.provide(TestClock.layer()),
    ),
  )
}

const text = { type: "object", properties: { title: { type: "string" }, project: { type: "string" } } }
const issue: CapabilityInfo = {
  id: "app/issues.create", effect: "change", contract: "c", input: text,
  output: { type: "object", properties: { id: { type: "string" } } },
  object: { type: "app/project", id: ["project"] }, returns: { type: "app/issue", id: ["id"] },
}
const send: CapabilityInfo = { id: "app/mail.send", effect: "send", contract: "c", input: text, output: { type: "null" } }
const list: CapabilityInfo = {
  id: "app/issues.list", effect: "read", contract: "c", input: text, output: {},
  returns: { type: "app/issue", id: ["id"] }, listed: true,
}
const offered = [issue, send]
const project = { type: "app/project", id: ["p1"] }
const made = { type: "app/issue", id: ["i1"] }
const operationInput = { text: "a" }

const all = (kept: PluginHistory) => Effect.promise(async () =>
  (await kept.query({ area: "team" }, 1_000)).toReversed())
const started = (lines: readonly HistoryLine[]) => lines.filter((line) => line.kind === "started")
const finished = (lines: readonly HistoryLine[]) => lines.filter((line) => line.kind === "finished")

// A call of the handler of the operation that `outer` runs.
const inner = (calls: Calls, outer: AccessRequest, target: string, input: Json) =>
  calls.call({ ...outer, target, input, cause: { ...outer.cause, depth: outer.cause.depth + 1 } })

/** Runs one call where the operation is the given handler over the real history. */
const scenario = async (
  script: Script,
  handler: (calls: Calls, outer: AccessRequest) => Effect.Effect<Json, CallFailed>,
) => {
  const kept = createMemoryHistory()
  let calls: Calls | undefined
  const fakes = neighbours({
    offered,
    answer: () => Promise.resolve({ id: "i1" }),
    ...script,
    run: (outer) => Effect.suspend(() => (calls === undefined ? Effect.die("no calls") : handler(calls, outer))),
  })
  const result = await withCalls(fakes, (given) => {
    calls = given
    return Effect.all({ answer: Effect.result(given.call(request(operation, { input: operationInput }))), lines: all(kept) })
  }, kept)
  return { ...result, fakes }
}

const refusalOf = (answer: { readonly _tag: string; readonly failure?: CallFailed }) => {
  const failure = answer.failure
  return failure === undefined ? undefined : { code: failure.code, retry: failure.retry, detail: failure.detail }
}

const failsAfter = (first: boolean) => (calls: Calls, outer: AccessRequest) =>
  Effect.gen(function* () {
    if (first) {
      yield* inner(calls, outer, issue.id, { project: "p1" })
    }
    return yield* inner(calls, outer, send.id, {})
  })
const refusesSend: Script = {
  decide: (value) => Effect.succeed(value.target === send.id ? "after-grant" : "allowed"),
}

test("a partly done operation says what it did and must not be repeated", async () => {
  const { answer, lines } = await scenario(refusesSend, failsAfter(true))
  assert.deepEqual(refusalOf(answer), {
    code: "denied", retry: "never", detail: { done: [{ target: issue.id, objects: [project, made] }] },
  })
  const outer = finished(lines).at(-1)
  assert.equal(outer?.kind === "finished" ? outer.result : undefined, "denied")
})

test("an operation that fails before the first change keeps its error", async () => {
  const { answer, lines } = await scenario(refusesSend, failsAfter(false))
  assert.deepEqual(refusalOf(answer), { code: "denied", retry: "after-grant", detail: undefined })
  assert.deepEqual(finished(lines).map((line) => (line.kind === "finished" ? line.result : "")), ["denied"])
})

test("each changing call inside an operation is an activity of its own", async () => {
  const { lines, fakes } = await scenario({}, (calls, outer) =>
    Effect.andThen(
      inner(calls, outer, issue.id, { project: "p1" }),
      inner(calls, outer, issue.id, { project: "p1" }),
    ))
  const starts = started(lines).map((line) => (line.kind === "started" ? line : assert.fail()))
  assert.deepEqual(starts.map((line) => line.outer), [undefined, "a1", "a1"])
  assert.deepEqual(starts.map((line) => line.root), ["a1", "a1", "a1"])
  const activities = fakes.seen.origins.map((origin) => origin.activity)
  assert.equal(new Set(["a1", ...activities]).size, 3)
  assert.deepEqual(starts.slice(1).map((line) => line.activity), activities)
  assert.deepEqual(starts[1]?.objects, [project])
})

test("reading writes no line and stays in the activity of the caller", async () => {
  const { lines, fakes } = await scenario({ effect: "read" }, (calls, outer) =>
    inner(calls, outer, capability, { text: "a" }))
  assert.deepEqual(lines, [])
  assert.deepEqual(fakes.seen.origins.map((origin) => origin.activity), ["a1"])
})

test("a change without a named object says so", async () => {
  const { lines } = await scenario({ answer: () => Promise.resolve(null) }, (calls, outer) =>
    inner(calls, outer, send.id, {}))
  const ends = finished(lines).map((line) => (line.kind === "finished" ? line : assert.fail()))
  assert.deepEqual(ends.map((line) => line.unknownObjects), [true, undefined])
})

test("when the history cannot store the start, nothing runs", async () => {
  const kept = createMemoryHistory()
  const down: PluginHistory = { ...kept, append: () => Promise.reject(new Error("down")) }
  const fakes = neighbours({ offered })
  const failures = await withCalls(fakes, (calls) =>
    Effect.all([
      Effect.flip(calls.call(request())),
      Effect.flip(calls.call(request(issue.id, { input: {} }))),
    ]), down)
  for (const { code, retry, detail } of failures) {
    assert.deepEqual({ code, retry, detail }, { code: "failed", retry: "later", detail: { reason: "history" } })
  }
  assert.equal(fakes.seen.ran.length + fakes.seen.answered.length, 0)
})

test("an error, a defect and a timeout all finish the activity", async () => {
  const change = request(issue.id, { input: { project: "p1" } })
  const ways: ReadonlyArray<readonly [Script, AccessRequest, string]> = [
    [{ run: () => Effect.fail(new CallFailed({ code: "limited", retry: "later" })) }, request(), "limited"],
    [{ run: () => Effect.die(new Error("broken")) }, request(), "failed"],
    [{ offered, answer: () => new Promise<Json>(() => {}) }, change, "timeout"],
  ]
  for (const [script, value, result] of ways) {
    const kept = createMemoryHistory()
    const lines = await withCalls(neighbours(script), (calls) =>
      Effect.gen(function* () {
        const calling = yield* Effect.forkChild(Effect.exit(calls.call(value)), { startImmediately: true })
        yield* TestClock.adjust("10 seconds")
        yield* Fiber.join(calling)
        return yield* all(kept)
      }), kept)
    assert.deepEqual(finished(lines).map((line) => (line.kind === "finished" ? line.result : "")), [result], result)
  }
})

test("a long operation is finished once, when its work ends, although the caller left", async () => {
  const kept = createMemoryHistory()
  const fakes = neighbours({ long: true, run: () => Effect.never })
  const early = await withCalls(fakes, (calls) =>
    Effect.gen(function* () {
      const calling = yield* Effect.forkChild(
        Effect.flip(calls.call(request(operation, { deadline: 1_000 }))), { startImmediately: true })
      yield* TestClock.adjust("1 second")
      assert.equal((yield* Fiber.join(calling)).code, "timeout")
      return yield* all(kept)
    }), kept)
  assert.deepEqual(early.map((line) => line.kind), ["started"])
  // The Host has closed since.
  const lines = await Effect.runPromise(all(kept))
  assert.deepEqual(finished(lines).map((line) => (line.kind === "finished" ? line.result : "")), ["cancelled"])
})

const rows = { complete: true, items: [{ id: "i1" }, { id: "i2" }, { id: "i3" }] }
const listed = async (script: Script, answer: Json = rows, caller = true) => {
  const fakes = neighbours({ offered: [list], answer: () => Promise.resolve(answer), ...script })
  const value = request(list.id, { input: {} })
  return withCalls(fakes, (calls) => Effect.result(calls.call(caller
    ? { ...value, caller: { plugin: "acme/a", version: "1.0.0", contribution: "acme/a/tab" } }
    : value)), createMemoryHistory())
}
const notThird = (objects: readonly { readonly id: readonly string[] }[]) => objects.map(({ id }) => id[0] !== "i3")
const two = { complete: false, visible: [{ id: "i1" }, { id: "i2" }] }

test("rows of a list without a permission are taken out", async () => {
  const granted = [{ type: "app/issue", id: ["i1"] }]
  const valueOf = async (...args: Parameters<typeof listed>) => {
    const result = await listed(...args)
    return result._tag === "Success" ? result.success : refusalOf(result)
  }
  assert.deepEqual(await valueOf({ objects: granted, visible: notThird }), two)
  assert.deepEqual(await valueOf({}), rows)
  // With access to every object, a row can still be refused.
  assert.deepEqual(await valueOf({ visible: notThird }), two)
  assert.deepEqual(await valueOf({ visible: notThird }, rows, false), rows)
  assert.deepEqual(await valueOf({}, { complete: false, visible: [{ id: "i1" }] }), {
    complete: false, visible: [{ id: "i1" }],
  })
  assert.deepEqual(await valueOf({}, { complete: true, items: [{ id: "i1" }, { name: "no id" }] }), {
    complete: false, visible: [{ id: "i1" }],
  })
  const { returns: _, ...unnamed } = list
  assert.deepEqual(await valueOf({ offered: [unnamed], objects: granted }), {
    code: "denied", retry: "never", detail: undefined,
  })
  // A plugin gets no list whose rows cannot be asked about, even with access to every object.
  assert.deepEqual(await valueOf({ offered: [unnamed] }), { code: "denied", retry: "never", detail: undefined })
  assert.deepEqual(await valueOf({ offered: [unnamed] }, rows, false), rows)
})

test("no text of the input or of an error gets into a line", async () => {
  const secret = "secret text"
  const script: Script = {
    answer: () => Promise.reject(Object.assign(new Error(secret), { code: secret })),
    run: () => Effect.fail(new CallFailed({ code: secret, retry: "never", detail: { title: secret } })),
  }
  const kept = createMemoryHistory()
  const lines = await withCalls(neighbours({ offered, ...script }), (calls) =>
    Effect.gen(function* () {
      yield* Effect.flip(calls.call(request(issue.id, { input: { title: secret, project: "p1" } })))
      yield* Effect.flip(calls.call(request(operation, { input: { text: secret } })))
      return yield* all(kept)
    }), kept)
  assert.equal(finished(lines).length, 2)
  assert.ok(!JSON.stringify(lines).includes(secret))
})
