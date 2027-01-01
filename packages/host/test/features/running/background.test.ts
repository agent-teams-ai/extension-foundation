import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { CallFailed } from "../../../src/features/plugin-instance/index.ts"
import type { Cause } from "../../../src/features/plugin-instance/index.ts"
import { barrier, every, installation, manifest, ports, scenario, world } from "./support.ts"

const bot = { kind: "service" as const, id: "bot" }

test("background work runs as the subject that the application names, a gap is reported once", async () => {
  const runs: Cause[] = []
  const seen = world({
    behaviour: async (_c, _i, why) => {
      runs.push(why)
    },
  })
  const answers: Array<() => Promise<typeof bot | undefined>> = [
    async () => bot,
    async () => undefined,
    async () => {
      throw new Error("the application is down")
    },
    async () => bot,
    async () => undefined,
  ]
  seen.background = () => answers.shift()?.() ?? Promise.resolve(bot)
  await scenario(seen, ({ running, installations }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest([every("1m")]))
      yield* running.start(initial, manifest([every("1m")]), ports)
      yield* TestClock.adjust("5 minutes")
    }),
  )
  assert.deepEqual(runs.map((why) => why.subject), [bot, bot])
  assert.deepEqual(seen.entries.map((entry) => entry.code), ["no-subject", "no-subject"])
  assert.deepEqual(seen.entries.map((entry) => entry.contribution), ["acme/projects/tick", "acme/projects/tick"])
  assert.deepEqual(seen.asked, ["w1 acme/projects ann", "w1 acme/projects ann", "w1 acme/projects ann", "w1 acme/projects ann", "w1 acme/projects ann"])
})

test("a subject that does not answer in 5 s skips the run and the schedule goes on", async () => {
  let runs = 0
  const seen = world({
    behaviour: async () => {
      runs += 1
    },
  })
  seen.background = () => new Promise(() => undefined)
  await scenario(seen, ({ running, installations }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest([every("1m")]))
      yield* running.start(initial, manifest([every("1m")]), ports)
      yield* TestClock.adjust("1 minute")
      yield* TestClock.adjust("5 seconds")
      seen.background = async () => bot
      yield* TestClock.adjust("55 seconds")
      assert.equal(runs, 1)
    }),
  )
  assert.deepEqual(seen.entries.map((entry) => entry.code), ["no-subject"])
})

test("a run is written to the history before it starts and after it ends", async () => {
  const seen = world()
  const results: Array<() => Promise<unknown>> = [
    async () => null,
    async () => {
      throw new CallFailed({ code: "denied", retry: "never" })
    },
  ]
  seen.behaviour = async () => results.shift()?.()
  await scenario(seen, ({ running, installations }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest([every("1m")]))
      yield* running.start(initial, manifest([every("1m")]), ports)
      yield* TestClock.adjust("2 minutes")
    }),
  )
  const [first] = seen.started
  assert.ok(first !== undefined)
  assert.deepEqual(first, {
    area: "w1",
    activity: first.activity,
    root: first.activity,
    subject: { kind: "person", id: "ann" },
    caller: { plugin: "acme/projects", version: "1.0.0", contribution: "acme/projects/tick" },
    target: "acme/projects/tick",
    effect: "change",
    objects: [],
  })
  assert.deepEqual(seen.finished.map(({ code }) => code), ["done", "denied"])
  assert.equal(seen.finished[0]?.activity, first.activity)
})

test("a run that takes too long or is cancelled says so in the history", async () => {
  const blocked = barrier()
  const seen = world({ behaviour: () => blocked.wait() })
  await scenario(seen, ({ running, installations }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest([every("1m")]))
      yield* running.start(initial, manifest([every("1m")]), ports)
      yield* TestClock.adjust("6 minutes")
      yield* TestClock.adjust("1 minute")
      const stopping = yield* Effect.forkChild(running.stop(installation().key), { startImmediately: true })
      yield* TestClock.adjust("5 seconds")
      yield* Fiber.join(stopping)
    }).pipe(Effect.ensuring(Effect.sync(() => { blocked.release() }))),
  )
  assert.deepEqual(seen.finished.map(({ code }) => code), ["timeout", "cancelled"])
})

test("if the history cannot store the start, the contribution is not called", async () => {
  let runs = 0
  const seen = world({
    behaviour: async () => {
      runs += 1
    },
  })
  seen.historyDown = true
  await scenario(seen, ({ running, installations }) =>
    Effect.gen(function* () {
      const initial = yield* installations.create(installation(), manifest([every("1m")]))
      yield* running.start(initial, manifest([every("1m")]), ports)
      yield* TestClock.adjust("2 minutes")
    }),
  )
  assert.equal(runs, 0)
  assert.deepEqual(seen.entries.map((entry) => entry.code), ["history-failed", "history-failed"])
  assert.deepEqual(seen.finished, [])
})
