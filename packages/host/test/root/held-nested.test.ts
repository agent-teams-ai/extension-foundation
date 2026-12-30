import type { AssetDelivery } from "../../src/features/connections/index.ts"
import assert from "node:assert/strict"
import test from "node:test"
import type { Json } from "@extension-foundation/core"
import { effectFor } from "@get-modular/effect"
import { Cause, Clock, Context, Deferred, Effect, Exit, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { hostModules } from "../../src/composition/host.modules.ts"
import { hostInputs } from "../../src/composition/host.inputs.ts"
import type { HostPorts } from "../../src/composition/host.inputs.ts"
import { connectionsModule } from "../../src/features/connections/composition/connections.module.ts"
import type { Connections } from "../../src/features/connections/contracts/connections.ts"
import { callsModule } from "../../src/features/calls/composition/calls.module.ts"
import type { Calls } from "../../src/features/calls/contracts/calls.ts"
import { commandsModule } from "../../src/features/commands/composition/commands.module.ts"
import type { Commands } from "../../src/features/commands/contracts/commands.ts"
import { runningModule } from "../../src/features/running/composition/running.module.ts"
import type { Running } from "../../src/features/running/contracts/running.ts"
import { nativeInputs, ann, archiveOf, data } from "./host-support.ts"
import type { Data } from "./host-support.ts"
import { oneOwner } from "../../src/index.ts"

const plugin = "acme/a"
const outer = "acme/a/outer"
const inner = "acme/a/inner"
const key = { area: "notes", plugin }
const schema = { type: "object", properties: { step: { type: "string" } }, required: ["step"], additionalProperties: false } as const
type Ctx = { readonly call: (operation: { readonly op: string }, input: Json) => Promise<Json> }
type Roots = { readonly commands: Commands; readonly running: Running; readonly connections: Connections<AssetDelivery>; readonly calls: Calls }
class HeldRoots extends Context.Service<HeldRoots, Roots>()("test/held-nested/Roots") {}

function fixture(long?: "outer" | "inner") {
  const given = data()
  const entered = Promise.withResolvers<void>()
  const finished = Promise.withResolvers<void>()
  const outerFinished = Promise.withResolvers<void>()
  const next = Promise.withResolvers<void>()
  let calls = 0
  let late: (() => Promise<Json>) | undefined
  given.archives.set(plugin, archiveOf(plugin, {
    contributes: [
      { id: "acme/a/outer-handler", action: "handle", target: outer, fields: {}, uses: [{ id: inner }], file: "logic/write.js" },
      { id: "acme/a/inner-handler", action: "handle", target: inner, fields: {}, uses: [], file: "logic/write.js" },
    ],
    opens: { places: [], items: [], events: [], operations: [outer, inner].map((id) => ({
      id, ...(id === (long === "outer" ? outer : long === "inner" ? inner : undefined) ? { long: true as const } : {}), exportName: id === outer ? "outer" : "inner", input: schema, output: { type: "string" }, allow: ["handle"], uses: [],
    })) },
  }))
  const files: Data["files"] = { ...given.files, load: async () => ({ run: async (input: { readonly step: string }, ctx: Ctx) => {
    assert.equal("lifetime" in ctx, false)
    if (input.step === "outer") {
      late = () => ctx.call({ op: inner }, { step: "inner" })
      entered.resolve()
      await next.promise
      try { return await late() } finally { outerFinished.resolve() }
    }
    calls += 1
    finished.resolve()
    return "nested"
  } }) }
  return { given: { ...given, files }, entered: entered.promise, finished: finished.promise, outerFinished: outerFinished.promise, proceed: () => next.resolve(), calls: () => calls, late: () => late }
}

function inputsOf(given: Data) {
  return {
    ...nativeInputs,
    storage: { "extension-foundation/host/storage": given.storage },
    files: { "extension-foundation/host/files": given.files },
    capabilities: { "extension-foundation/host/application-capabilities": { list: () => [], run: async () => null } },
    events: { "extension-foundation/host/application-events": [] },
    sources: { "extension-foundation/host/package-sources": [{ name: "mem", read: async (reference: string) => {
      const bytes = given.archives.get(reference.slice(4))
      if (bytes === undefined) throw new Error("unknown test package")
      return bytes
    } }] },
    networkAllow: { "extension-foundation/host/network-allow": [] },
    rights: { "extension-foundation/host/rights": given.rights ?? oneOwner(ann.id) },
    history: { "extension-foundation/host/plugin-history": given.history },
    secrets: { "extension-foundation/host/secret-store": given.secrets },
  }
}

/** A separate fresh capture is the negative control; it cannot use the admitted root's continuation. */
const assertHeld = (running: Running, deadline: number) => Effect.gen(function* () {
  const fresh = running.capture(key, { deadline })
  if (fresh !== undefined) yield* fresh.release
  assert.equal(fresh, undefined, "copying hold must refuse an unrelated physical capture")
})

function probe({ commands, running }: Roots, world: ReturnType<typeof fixture>, mark: (stage: string) => void) {
  return Effect.gen(function* () {
    const access = { connection: undefined, current: () => !commands.closed() }
    const area = yield* commands.area(key.area)
    const reviewed = yield* area.preview(`mem:${plugin}`, ann, access)
    yield* area.install(reviewed.preview, ann, "fresh", access)
    const deadline = (yield* Clock.currentTimeMillis) + 60_000
    const original = running.observe(key)
    assert.ok(original)
    const control = running.capture(key, { deadline })
    assert.ok(control, "the runtime admits a physical capture before the hold")
    yield* control.release
    const release = yield* Deferred.make<void>()
    const held = yield* Deferred.make<void>()
    const work = Effect.gen(function* () {
      mark("calling")
      const calling = yield* Effect.forkChild(area.call(outer, { step: "outer" }, { by: ann }))
      yield* Effect.promise(() => world.entered)
      const holding = yield* Effect.forkChild(Effect.scoped(Effect.gen(function* () {
        yield* running.hold(key, 10_000)
        yield* Deferred.succeed(held, undefined)
        yield* Deferred.await(release)
      })), { startImmediately: true })
      yield* assertHeld(running, deadline)
      world.proceed()
      mark("joining child")
      const result = yield* Fiber.await(calling)
      assert.ok(Exit.isSuccess(result), Exit.isFailure(result) ? Cause.pretty(result.cause) : "the real SDK child call must succeed")
      assert.equal(result.value, "nested", "the actual SDK child call continues through Calls and Actions while held")
      mark("awaiting drained hold")
      yield* Deferred.await(held)
      assert.equal(world.calls(), 1)
      assert.equal(running.observe(key)?.executionId, original.executionId)
      yield* assertHeld(running, deadline)
      const late = world.late()
      assert.ok(late)
      mark("rejecting closed SDK context")
      yield* Effect.promise(() => assert.rejects(late, (error: unknown) =>
        typeof error === "object" && error !== null && "code" in error && error.code === "unavailable"))
      assert.equal(world.calls(), 1, "the closed SDK context cannot reuse its previous root")
      yield* Deferred.succeed(release, undefined)
      yield* Fiber.join(holding)
      mark("hold released")
    })
    yield* work.pipe(Effect.ensuring(Effect.sync(world.proceed)), Effect.ensuring(Effect.asVoid(Deferred.succeed(release, undefined))))
    mark("closing commands")
    assert.equal((yield* commands.close).settled, true)
    mark("commands closed")
  })
}

test("a real Host child call continues on its admitted generation during a copying hold", { timeout: 20_000 }, async () => {
  const world = fixture()
  const prepared = await effectFor<HostPorts>().prepare({
    profileId: "extension-foundation/host/test/held-nested", modules: hostModules,
    roots: { commands: commandsModule, running: runningModule, connections: connectionsModule, calls: callsModule }, inputs: hostInputs,
  })
  if (prepared.status !== "prepared") assert.fail(JSON.stringify(prepared))
  const stages: string[] = []
  const exit = await Effect.runPromise(Effect.exit(Effect.flatMap(HeldRoots, (roots) => probe(roots, world, (stage) => { stages.push(stage) })).pipe(
    Effect.provide(prepared.prepared.layer(HeldRoots, { inputs: inputsOf(world.given) })),
  )))
  assert.ok(Exit.isSuccess(exit), JSON.stringify({ stages, cause: Exit.isFailure(exit) ? Cause.pretty(exit.cause) : undefined }))
})

test("an accepted long native call keeps its captured generation while history outlives the caller", { timeout: 20_000 }, async () => {
  const world = fixture("outer")
  const started = Promise.withResolvers<void>()
  const resume = Promise.withResolvers<void>()
  const completed = Promise.withResolvers<void>()
  let outerActivity = ""
  const history = { ...world.given.history, append: async (line: Parameters<Data["history"]["append"]>[0]) => {
    if (line.kind === "started" && line.target === outer) {
      outerActivity = line.activity
      started.resolve()
      await resume.promise
    }
    await world.given.history.append(line)
    if (line.kind === "finished" && line.activity === outerActivity) completed.resolve()
  } }
  const prepared = await effectFor<HostPorts>().prepare({
    profileId: "extension-foundation/host/test/long-native", modules: hostModules,
    roots: { commands: commandsModule, running: runningModule, connections: connectionsModule, calls: callsModule }, inputs: hostInputs,
  })
  if (prepared.status !== "prepared") assert.fail(JSON.stringify(prepared))
  await Effect.runPromise(Effect.flatMap(HeldRoots, ({ commands, running, calls }) => Effect.gen(function* () {
    const access = { connection: undefined, current: () => !commands.closed() }
    const area = yield* commands.area(key.area)
    const reviewed = yield* area.preview(`mem:${plugin}`, ann, access)
    yield* area.install(reviewed.preview, ann, "fresh", access)
    const original = running.observe(key)
    assert.ok(original)
    // History has its own 5 s ACK budget. This trusted TEST caller expires earlier,
    // so the real Calls owner can outlive its observer without a storage failure.
    const deadline = (yield* Clock.currentTimeMillis) + 1_000
    const cause = { activity: "test-long", root: "test-long", depth: 0, deadline, subject: ann }
    const call = yield* Effect.forkChild(Effect.flip(calls.call({ area: key.area, target: outer, input: { step: "outer" }, cause })))
    yield* Effect.promise(() => started.promise)
    yield* TestClock.adjust(1_000)
    const failure = yield* Fiber.join(call)
    assert.ok("code" in failure)
    assert.equal(failure.code, "timeout", JSON.stringify({ failure, diagnostics: yield* area.diagnostics() }))
    assert.equal(world.calls(), 0)
    resume.resolve()
    yield* Effect.promise(() => world.entered)
    assert.equal(running.observe(key)?.executionId, original.executionId)
    world.proceed()
    yield* Effect.promise(() => world.finished)
    yield* Effect.promise(() => completed.promise)
    yield* TestClock.adjust(0)
    assert.equal(world.calls(), 1)
    assert.equal((yield* commands.close).settled, true)
  }).pipe(Effect.ensuring(Effect.sync(() => { resume.resolve(); world.proceed() })))).pipe(
    Effect.provide(prepared.prepared.layer(HeldRoots, { inputs: inputsOf({ ...world.given, history }) })),
    Effect.provide(TestClock.layer()),
  ))
})

test("an accepted nested long native call survives its parent's actual completion", { timeout: 20_000 }, async () => {
  const world = fixture("inner")
  const started = Promise.withResolvers<void>()
  const resume = Promise.withResolvers<void>()
  const completed = Promise.withResolvers<void>()
  let innerActivity = ""
  const history = { ...world.given.history, append: async (line: Parameters<Data["history"]["append"]>[0]) => {
    if (line.kind === "started" && line.target === inner) {
      innerActivity = line.activity
      started.resolve()
      await resume.promise
    }
    await world.given.history.append(line)
    if (line.kind === "finished" && line.activity === innerActivity) completed.resolve()
  } }
  const prepared = await effectFor<HostPorts>().prepare({
    profileId: "extension-foundation/host/test/nested-long-native", modules: hostModules,
    roots: { commands: commandsModule, running: runningModule, connections: connectionsModule, calls: callsModule }, inputs: hostInputs,
  })
  if (prepared.status !== "prepared") assert.fail(JSON.stringify(prepared))
  const program = Effect.flatMap(HeldRoots, ({ commands, running, calls }) => Effect.gen(function* () {
    const access = { connection: undefined, current: () => !commands.closed() }
    const area = yield* commands.area(key.area)
    const reviewed = yield* area.preview(`mem:${plugin}`, ann, access)
    yield* area.install(reviewed.preview, ann, "fresh", access)
    const original = running.observe(key)
    assert.ok(original)
    // History has its own 5 s ACK budget. This trusted TEST caller expires earlier,
    // so the real Calls owner can outlive its observer without a storage failure.
    const deadline = (yield* Clock.currentTimeMillis) + 1_000
    const cause = { activity: "test-long", root: "test-long", depth: 0, deadline, subject: ann }
    const call = yield* Effect.forkChild(Effect.flip(calls.call({ area: key.area, target: outer, input: { step: "outer" }, cause })))
    yield* Effect.promise(() => world.entered)
    world.proceed()
    yield* Effect.promise(() => started.promise)
    yield* TestClock.adjust(1_000)
    const failure = yield* Fiber.join(call)
    assert.ok("code" in failure)
    assert.equal(failure.code, "timeout", JSON.stringify({ failure, diagnostics: yield* area.diagnostics() }))
    yield* Effect.promise(() => world.outerFinished)
    yield* TestClock.adjust(0)
    assert.equal(world.calls(), 0)
    resume.resolve()
    yield* Effect.promise(() => world.finished)
    yield* Effect.promise(() => completed.promise)
    yield* TestClock.adjust(0)
    assert.equal(world.calls(), 1)
    assert.equal(running.observe(key)?.executionId, original.executionId)
    assert.equal((yield* commands.close).settled, true)
  }).pipe(Effect.ensuring(Effect.sync(() => { resume.resolve(); world.proceed() }))))
  await Effect.runPromise(program.pipe(
    Effect.provide(prepared.prepared.layer(HeldRoots, { inputs: inputsOf({ ...world.given, history }) })),
    Effect.provide(TestClock.layer()),
  ))
})

test("native dependency scopes retain the profile session until an abandoned invocation actually ends", { timeout: 20_000 }, async () => {
  const world = fixture()
  let actualEnded = false
  let releases = 0
  let shutdown: Pick<Roots, "commands" | "running"> | undefined
  let lateHostCall: Effect.Effect<unknown, unknown> | undefined
  void world.outerFinished.then(() => { actualEnded = true })
  const storage: Data["storage"] = { ...world.given.storage, installationSlots: {
    ...world.given.storage.installationSlots,
    release: async (owner) => {
      assert.equal(actualEnded, true, "the exact profile session outlives native invocation custody")
      releases += 1
      await world.given.storage.installationSlots.release(owner)
    },
  } }
  const prepared = await effectFor<HostPorts>().prepare({
    profileId: "extension-foundation/host/test/native-finalizer", modules: hostModules,
    roots: { commands: commandsModule, running: runningModule, connections: connectionsModule, calls: callsModule }, inputs: hostInputs,
  })
  if (prepared.status !== "prepared") assert.fail(JSON.stringify(prepared))
  const scoped = Effect.flatMap(HeldRoots, ({ commands, running }) => Effect.gen(function* () {
    shutdown = { commands, running }
    const access = { connection: undefined, current: () => !commands.closed() }
    const area = yield* commands.area(key.area)
    lateHostCall = area.call(inner, { step: "inner" }, { by: ann })
    const reviewed = yield* area.preview(`mem:${plugin}`, ann, access)
    yield* area.install(reviewed.preview, ann, "fresh", access)
    const caller = yield* Effect.forkChild(area.call(outer, { step: "outer" }, { by: ann }))
    yield* Effect.promise(() => world.entered)
    // A normal parent return does not establish that the SDK request was aborted.
    yield* Fiber.interrupt(caller)
    const canceled = yield* Fiber.await(caller)
    assert.ok(Exit.hasInterrupts(canceled), "the real caller must be interrupted before native teardown")
    // No explicit Commands.close: native dependency scopes alone own this shutdown.
  })).pipe(Effect.provide(prepared.prepared.layer(HeldRoots, { inputs: inputsOf({ ...world.given, storage }) })))
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const closing = yield* Effect.forkChild(scoped)
    yield* Effect.promise(() => world.entered)
    yield* TestClock.adjust(6_000)
    assert.equal(actualEnded, false)
    assert.ok(shutdown)
    assert.equal(shutdown.commands.closed(), true, "native finalization has closed Host admission")
    assert.ok(lateHostCall)
    const refused = yield* Effect.exit(lateHostCall)
    assert.ok(Exit.isFailure(refused), "the retained public entry must refuse a fresh call after Host cutoff")
    const failure = Cause.squash(refused.cause)
    assert.ok(typeof failure === "object" && failure !== null && "code" in failure && failure.code === "host-closed")
    assert.equal(world.calls(), 0)
    // EffectClock advancement does not drain the native Promise bridges used by
    // Actions.close before Commands can reach Running.stop. Observe the real phase.
    for (let turn = 0; turn < 100 && shutdown.running.status(key) === "running"; turn += 1) {
      yield* Effect.promise(() => new Promise<void>(resolve => setImmediate(resolve)))
    }
    assert.equal(shutdown.running.status(key), "stopping", "native shutdown has fenced this physical runtime")
    const fresh = shutdown.running.capture(key, { deadline: (yield* Clock.currentTimeMillis) + 1_000 })
    if (fresh !== undefined) yield* fresh.release
    assert.equal(fresh, undefined, "the actual stopped owner must refuse fresh physical capture")
    yield* TestClock.adjust(6_000)
    assert.equal(actualEnded, false)
    assert.equal(releases, 0, "six seconds of actual retirement cannot dispose a still-borrowed provider")
    world.proceed()
    yield* Effect.promise(() => world.outerFinished)
    yield* TestClock.adjust(1_000)
    yield* Fiber.join(closing)
    assert.equal(releases, 1)
    assert.equal(world.calls(), 0, "the aborted SDK context cannot start a late child effect")
  })).pipe(Effect.ensuring(Effect.sync(world.proceed)), Effect.provide(TestClock.layer())))
})

test("an ordinary operation waits for a copying hold and resumes on the original generation", { timeout: 20_000 }, async () => {
  const world = fixture()
  const prepared = await effectFor<HostPorts>().prepare({
    profileId: "extension-foundation/host/test/held-ordinary-repro", modules: hostModules,
    roots: { commands: commandsModule, running: runningModule, connections: connectionsModule, calls: callsModule }, inputs: hostInputs,
  })
  if (prepared.status !== "prepared") assert.fail(JSON.stringify(prepared))
  const phases: string[] = []
  const exit = await Effect.runPromise(Effect.exit(Effect.flatMap(HeldRoots, ({ commands, running }) => Effect.gen(function* () {
    const access = { connection: undefined, current: () => !commands.closed() }
    const area = yield* commands.area(key.area)
    const reviewed = yield* area.preview(`mem:${plugin}`, ann, access)
    yield* area.install(reviewed.preview, ann, "fresh", access)
    assert.equal(yield* area.call(inner, { step: "inner" }, { by: ann }), "nested")
    phases.push("baseline passed")
    const release = yield* Deferred.make<void>()
    const drained = yield* Deferred.make<void>()
    const work = Effect.gen(function* () {
      const original = yield* Effect.forkChild(area.call(outer, { step: "outer" }, { by: ann }))
      yield* Effect.promise(() => world.entered)
      const holding = yield* Effect.forkChild(Effect.scoped(Effect.gen(function* () {
        yield* running.hold(key, 10_000)
        yield* Deferred.succeed(drained, undefined)
        yield* Deferred.await(release)
      })), { startImmediately: true })
      yield* assertHeld(running, (yield* Clock.currentTimeMillis) + 60_000)
      phases.push("hold active")
      const fresh = yield* Effect.forkChild(area.call(inner, { step: "inner" }, { by: ann }), { startImmediately: true })
      world.proceed()
      assert.equal(yield* Fiber.join(original), "nested")
      yield* Deferred.await(drained)
      assert.equal(world.calls(), 2, "only the baseline and original nested call reached the plugin while held")
      yield* Deferred.succeed(release, undefined)
      yield* Fiber.join(holding)
      assert.equal(yield* Fiber.join(fresh), "nested")
      assert.equal(yield* area.call(inner, { step: "inner" }, { by: ann }), "nested")
      assert.equal(world.calls(), 4)
      phases.push("queued and subsequent calls passed")
    })
    yield* work.pipe(Effect.ensuring(Effect.sync(world.proceed)), Effect.ensuring(Effect.asVoid(Deferred.succeed(release, undefined))))
    assert.equal((yield* commands.close).settled, true)
  })).pipe(Effect.provide(prepared.prepared.layer(HeldRoots, { inputs: inputsOf(world.given) })))))
  assert.ok(Exit.isSuccess(exit), JSON.stringify({ phases, cause: Exit.isFailure(exit) ? Cause.pretty(exit.cause) : undefined }))
})

test("stopping a held runtime wakes a waiting ordinary call without dispatch", { timeout: 20_000 }, async () => {
  const world = fixture()
  const prepared = await effectFor<HostPorts>().prepare({
    profileId: "extension-foundation/host/test/held-ordinary-stop", modules: hostModules,
    roots: { commands: commandsModule, running: runningModule, connections: connectionsModule, calls: callsModule }, inputs: hostInputs,
  })
  if (prepared.status !== "prepared") assert.fail(JSON.stringify(prepared))
  await Effect.runPromise(Effect.flatMap(HeldRoots, ({ commands, running }) => Effect.gen(function* () {
    const access = { connection: undefined, current: () => !commands.closed() }
    const area = yield* commands.area(key.area)
    const reviewed = yield* area.preview(`mem:${plugin}`, ann, access)
    yield* area.install(reviewed.preview, ann, "fresh", access)
    assert.equal(yield* area.call(inner, { step: "inner" }, { by: ann }), "nested")
    const release = yield* Deferred.make<void>()
    const acquired = yield* Deferred.make<void>()
    const work = Effect.gen(function* () {
      const holding = yield* Effect.forkChild(Effect.scoped(Effect.gen(function* () {
        yield* running.hold(key, 10_000)
        yield* Deferred.succeed(acquired, undefined)
        yield* Deferred.await(release)
      })), { startImmediately: true })
      yield* Deferred.await(acquired)
      yield* assertHeld(running, (yield* Clock.currentTimeMillis) + 10_000)
      const waiting = yield* Effect.forkChild(Effect.exit(area.call(inner, { step: "inner" }, { by: ann })), { startImmediately: true })
      assert.equal((yield* running.stop(key)).settled, true)
      const result = yield* Fiber.join(waiting)
      assert.ok(Exit.isFailure(result), "stopping must reject the waiting call")
      assert.equal(world.calls(), 1, "no new plugin invocation runs after stop")
      yield* Deferred.succeed(release, undefined)
      yield* Fiber.join(holding)
    })
    yield* work.pipe(Effect.ensuring(Effect.asVoid(Deferred.succeed(release, undefined))))
    assert.equal((yield* commands.close).settled, true)
  })).pipe(Effect.provide(prepared.prepared.layer(HeldRoots, { inputs: inputsOf(world.given) }))))
})
