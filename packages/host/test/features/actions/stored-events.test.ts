import assert from "node:assert/strict"
import test from "node:test"
import { Clock, Deferred, Effect } from "effect"
import { TestClock } from "effect/testing"
import type { TestActions as Actions } from "./support.ts"
import type { Cause } from "../../../src/features/plugin-instance/contracts/instance-factory.ts"
import { fail } from "./behaviors.ts"
import { contribution, manifest, operation } from "./manifests.ts"
import { settle } from "./scene.ts"
import { active, cause, withActions, world } from "./support.ts"
import type { World } from "./support.ts"

const choices = { revision: 1, picked: {}, order: {} }
const event = "acme/app/ping"
const data = { type: "object", properties: { n: { type: "integer" } } } as const

const listener = (name: string, ...events: readonly string[]) =>
  manifest(`x/${name}`, {
    contributes: events.map((target, index) => contribution(`x/${name}/on${index}`, "observe", target)),
  })

const eventsWorld = (...ids: readonly string[]): World => {
  const state = world()
  state.events.push(...ids.map((id) => ({ id, data })))
  return state
}

const publish = (actions: Actions, id: string, name: string = event, from: Cause = cause()) =>
  actions.emit("team", { name, id, data: { n: 1 } }, from)

const listen = (actions: Actions, ...names: readonly string[]) =>
  actions.refresh("team", active(...names.map((name) => listener(name, event))), choices, new Set())

const events = (state: World) => state.store.records("events")
const waitingOf = (state: World) => (events(state)[0]?.value as { waiting: Record<string, { tries: number }> }).waiting

const after = (state: World, millis: number) => Effect.andThen(TestClock.adjust(millis), settle(state))

const count = (state: World, id: string) => state.journal.filter((line) => line.startsWith(`${id} `)).length

test("after a restart only the unfinished listener of an event runs", async () => {
  const state = eventsWorld(event)
  state.handlers.set("x/a/on0", () => Effect.void)
  state.handlers.set("x/b/on0", () => Effect.never)
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* listen(actions, "a", "b")
      yield* publish(actions, "1")
      yield* settle(state)
    }),
  )
  state.handlers.set("x/b/on0", () => Effect.void)
  await withActions(state, (actions) => Effect.andThen(listen(actions, "a", "b"), settle(state)))
  assert.equal(count(state, "x/a/on0"), 1)
  assert.equal(count(state, "x/b/on0"), 2)
  assert.deepEqual(events(state), [])
})

test("a listener that fails three times runs at 0, 1, 6 and 36 seconds", async () => {
  const state = eventsWorld(event)
  const at: number[] = []
  state.handlers.set("x/a/on0", () =>
    Effect.flatMap(Clock.currentTimeMillis, (now) => {
      at.push(now)
      return at.length > 3 ? Effect.void : fail()
    }),
  )
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* listen(actions, "a")
      yield* publish(actions, "1")
      yield* settle(state)
      for (let second = 0; second < 40; second += 1) {
        yield* after(state, 1_000)
      }
    }),
  )
  assert.deepEqual(at, [0, 1_000, 6_000, 36_000])
  assert.deepEqual(events(state), [])
})

test("a listener that always fails is tried 8 times and dropped", async () => {
  const state = eventsWorld(event)
  state.handlers.set("x/a/on0", () => fail())
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* listen(actions, "a")
      yield* publish(actions, "1")
      yield* settle(state)
      for (const seconds of [1, 5, 30, 120, 600, 1_800, 7_200, 7_200]) {
        yield* after(state, seconds * 1_000)
      }
    }),
  )
  assert.equal(count(state, "x/a/on0"), 8)
  assert.equal(state.diagnostics.filter(({ code }) => code === "event-dropped").length, 1)
  assert.deepEqual(events(state), [])
})

test("the same event id while it waits is one delivery", async () => {
  const state = eventsWorld(event)
  const gate = Deferred.makeUnsafe<void>()
  state.handlers.set("x/a/on0", () => Deferred.await(gate))
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* listen(actions, "a")
      yield* Effect.all([publish(actions, "1"), publish(actions, "1")], { concurrency: 2 })
      yield* publish(actions, "1")
      yield* settle(state)
      yield* Deferred.succeed(gate, undefined)
      yield* settle(state)
    }),
  )
  assert.equal(count(state, "x/a/on0"), 1)
  assert.deepEqual(events(state), [])
})

test("an event that cannot be stored is refused and not delivered", async () => {
  const state = eventsWorld(event)
  state.handlers.set("x/a/on0", () => Effect.void)
  const failure = await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* listen(actions, "a")
      state.store.down = true
      const refused = yield* Effect.flip(publish(actions, "1"))
      yield* settle(state)
      state.store.down = false
      yield* publish(actions, "1")
      yield* settle(state)
      return refused
    }),
  )
  assert.equal(failure.code, "failed")
  assert.equal(failure.retry, "later")
  assert.equal(count(state, "x/a/on0"), 1)
})

test("an operation stays successful when its observation cannot be stored", async () => {
  const state = world()
  const op = "acme/app/save"
  state.handlers.set("acme/app/h", () => Effect.succeed({ title: "done" }))
  state.handlers.set("x/o/p", () => Effect.void)
  const app = manifest("acme/app", {
    operations: [operation(op)],
    contributes: [contribution("acme/app/h", "handle", op)],
  })
  const observer = manifest("x/o", { contributes: [contribution("x/o/p", "observe", op)] })
  state.store.down = true
  const result = await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* actions.refresh("team", active(app, observer), choices, new Set())
      const output = yield* actions.run({ area: "team", target: op, input: { title: "a" }, cause: cause() })
      yield* settle(state)
      return output
    }),
  )
  assert.deepEqual(result, { title: "done" })
  assert.equal(count(state, "x/o/p"), 0)
  assert.deepEqual(state.diagnostics.map(({ code }) => code), ["deliveries-lost"])
})

test("a waiting retry is dropped for a disabled plugin and tried for a failed one", async () => {
  const state = eventsWorld(event)
  state.handlers.set("x/a/on0", () => fail())
  state.handlers.set("x/b/on0", () => fail())
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* listen(actions, "a", "b")
      yield* publish(actions, "1")
      yield* settle(state)
      yield* listen(actions, "b")
      state.failed.add("x/b")
      yield* after(state, 1_000)
      assert.deepEqual(Object.keys(waitingOf(state)), ["x/b/on0"])
      assert.equal(waitingOf(state)["x/b/on0"]?.tries, 2)
      state.failed.delete("x/b")
      state.handlers.set("x/b/on0", () => Effect.void)
      yield* after(state, 5_000)
    }),
  )
  assert.equal(count(state, "x/a/on0"), 1)
  assert.equal(count(state, "x/b/on0"), 2)
  assert.deepEqual(events(state), [])
})

test("two listeners that finish together remove the record once", async () => {
  const state = eventsWorld(event)
  const gate = Deferred.makeUnsafe<void>()
  state.handlers.set("x/a/on0", () => Deferred.await(gate))
  state.handlers.set("x/b/on0", () => Deferred.await(gate))
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* listen(actions, "a", "b")
      yield* publish(actions, "1")
      yield* settle(state)
      yield* Deferred.succeed(gate, undefined)
      yield* settle(state)
      yield* after(state, 24 * 60 * 60 * 1_000)
    }),
  )
  await withActions(state, (actions) => Effect.andThen(listen(actions, "a", "b"), settle(state)))
  assert.equal(state.journal.length, 2)
  assert.deepEqual(events(state), [])
})

test("a success that cannot be saved is saved later without running the plugin again", async () => {
  const state = eventsWorld(event)
  state.handlers.set("x/a/on0", () => Effect.sync(() => void (state.store.down = true)))
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* listen(actions, "a")
      yield* publish(actions, "1")
      yield* settle(state)
      assert.equal(events(state).length, 1)
      state.store.down = false
      yield* after(state, 1_000)
    }),
  )
  assert.equal(count(state, "x/a/on0"), 1)
  assert.deepEqual(events(state), [])
})

test("the cascade of two plugins stops at 1,000 deliveries, also over a restart", async () => {
  const state = eventsWorld("acme/app/a", "acme/app/b")
  let finished = 0
  let sent = 0
  const answering = (actions: Actions, name: string, limit: number) => (_given: unknown, from: Cause) =>
    finished >= limit
      ? Effect.never
      : Effect.andThen(Effect.ignore(publish(actions, `${(sent += 1)}`, name, from)), Effect.sync(() => void (finished += 1)))
  const run = (limit: number) =>
    withActions(state, (actions) =>
      Effect.gen(function* () {
        state.handlers.set("x/a/on0", answering(actions, "acme/app/b", limit))
        state.handlers.set("x/b/on0", answering(actions, "acme/app/a", limit))
        yield* actions.refresh("team", active(listener("a", "acme/app/a"), listener("b", "acme/app/b")), choices, new Set())
        if (sent === 0) {
          yield* publish(actions, "first", "acme/app/a")
        }
        yield* settle(state)
      }),
    )
  await run(400)
  await run(Number.POSITIVE_INFINITY)
  assert.equal(finished, 1_000)
  assert.equal(state.diagnostics.filter(({ code }) => code === "cascade-limit").length, 1)
  assert.deepEqual(events(state), [])
})

test("a listener is not called while history cannot store its start, and a try is counted", async () => {
  const state = eventsWorld(event)
  state.handlers.set("x/a/on0", () => Effect.void)
  state.historyDown = true
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* listen(actions, "a")
      yield* publish(actions, "1")
      yield* settle(state)
      assert.equal(count(state, "x/a/on0"), 0)
      assert.equal(waitingOf(state)["x/a/on0"]?.tries, 1)
      state.historyDown = false
      yield* after(state, 1_000)
    }),
  )
  assert.equal(count(state, "x/a/on0"), 1)
  assert.deepEqual(state.history.map((line) => line.split(" ")[0]), ["start", "finish"])
  assert.deepEqual(events(state), [])
})

test("a delivery that the closing Host interrupts is finished as cancelled", async () => {
  const state = eventsWorld(event)
  state.handlers.set("x/a/on0", () => Effect.never)
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* listen(actions, "a")
      yield* publish(actions, "1")
      yield* settle(state)
    }),
  )
  assert.deepEqual(state.history.map((line) => line.replace(/^start .*/, "start")), ["start", "finish cancelled"])
  // The delivery was not lost: it is repeated after the restart.
  assert.equal(events(state).length, 1)
})

test("a corrupt record is reported, stays and does not disturb the others", async () => {
  const state = eventsWorld(event)
  state.handlers.set("x/a/on0", () => Effect.never)
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* listen(actions, "a")
      yield* publish(actions, "1")
      yield* settle(state)
    }),
  )
  state.store.put("events", "team/broken/1/", { nothing: true })
  state.handlers.set("x/a/on0", () => Effect.void)
  await withActions(state, (actions) => Effect.andThen(listen(actions, "a"), settle(state)))
  assert.equal(count(state, "x/a/on0"), 2)
  assert.deepEqual(state.diagnostics.map(({ code }) => code), ["event-broken"])
  assert.deepEqual(events(state).map(({ key }) => key), ["team/broken/1/"])
})

test("two runs of one operation in one activity are observed twice", async () => {
  const state = world()
  const op = "acme/app/save"
  state.handlers.set("acme/app/h", () => Effect.succeed({ title: "done" }))
  state.handlers.set("x/o/p", () => Effect.void)
  const app = manifest("acme/app", {
    operations: [operation(op)],
    contributes: [contribution("acme/app/h", "handle", op)],
  })
  const observer = manifest("x/o", { contributes: [contribution("x/o/p", "observe", op)] })
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* actions.refresh("team", active(app, observer), choices, new Set())
      for (const title of ["a", "b"]) {
        yield* actions.run({ area: "team", target: op, input: { title }, cause: cause() })
      }
      yield* settle(state)
    }),
  )
  assert.equal(count(state, "x/o/p"), 2)
})

const loading = (state: World, run: (actions: Actions) => Effect.Effect<unknown, unknown>) =>
  withActions(state, (actions) => Effect.orDie(Effect.andThen(run(actions), settle(state))))

for (const [what, idle, installed] of [
  ["the listener", "x/a", []],
  ["the owner of the event", "acme/app", ["a"]],
] as const) {
  test(`a stored delivery is held while ${what} is idle`, async () => {
    const state = eventsWorld(event)
    state.handlers.set("x/a/on0", () => Effect.never)
    await loading(state, (actions) => Effect.andThen(listen(actions, "a"), publish(actions, "1")))
    const stored = JSON.stringify(events(state))
    state.handlers.set("x/a/on0", () => Effect.void)
    await loading(state, (actions) =>
      Effect.gen(function* () {
        const plan = active(...installed.map((name) => listener(name, event)))
        yield* actions.refresh("team", plan, choices, new Set([idle]))
        yield* after(state, 24 * 60 * 60 * 1_000)
        assert.equal(count(state, "x/a/on0"), 1)
        assert.equal(JSON.stringify(events(state)), stored)
        yield* listen(actions, "a")
      }),
    )
    assert.equal(count(state, "x/a/on0"), 2)
    assert.deepEqual(events(state), [])
  })
}

test("held deliveries do not fill the queue, and are dropped after 30 days", async () => {
  const state = eventsWorld(event)
  state.handlers.set("x/a/on0", () => Effect.never)
  state.handlers.set("x/b/on0", () => Effect.void)
  await loading(state, (actions) =>
    Effect.andThen(
      listen(actions, "a"),
      Effect.forEach(Array.from({ length: 1_000 }, (_, index) => `${index}`), (id) => publish(actions, id)),
    ),
  )
  await loading(state, (actions) =>
    Effect.gen(function* () {
      const without = () => actions.refresh("team", active(listener("b", event)), choices, new Set(["x/a"]))
      yield* without()
      yield* publish(actions, "new", event, cause({ root: "another" }))
      yield* settle(state)
      assert.equal(count(state, "x/b/on0"), 1)
      assert.equal(events(state).length, 1_000)
      yield* TestClock.adjust(30 * 24 * 60 * 60 * 1_000 + 1)
      yield* without()
    }),
  )
  assert.equal(state.diagnostics.filter(({ code }) => code === "event-dropped").length, 1_000)
  assert.deepEqual(events(state), [])
})

test("an emit reconciles a lost answer before admitting its stored event", async () => {
  const state = eventsWorld(event)
  state.handlers.set("x/a/on0", () => Effect.void)
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* listen(actions, "a")
      state.store.losesAnswer = true
      yield* publish(actions, "1")
      yield* settle(state)
    }),
  )
  assert.equal(count(state, "x/a/on0"), 1)
  assert.deepEqual(events(state), [])
})

test("an emit cannot bypass incomplete stored-root recovery", async () => {
  const state = eventsWorld(event)
  state.handlers.set("x/a/on0", () => Effect.never)
  await loading(state, (actions) => Effect.andThen(listen(actions, "a"), publish(actions, "1")))
  state.handlers.set("x/a/on0", () => Effect.void)
  state.store.blind = true
  await loading(state, (actions) => Effect.gen(function* () {
    yield* listen(actions, "a")
    const refused = yield* Effect.flip(publish(actions, "1"))
    assert.deepEqual({ code: refused.code, retry: refused.retry, detail: refused.detail },
      { code: "failed", retry: "later", detail: { reason: "storage" } })
    assert.equal(count(state, "x/a/on0"), 1)
    assert.equal(events(state).length, 1, "the original durable delivery remains owned")
    state.store.blind = false
    yield* after(state, 1_000)
  }))
  assert.equal(count(state, "x/a/on0"), 2)
  assert.deepEqual(events(state), [])
})

test("a delivery that access could not decide counts a try and is not dropped", async () => {
  const state = eventsWorld(event)
  state.handlers.set("x/a/on0", () => Effect.void)
  state.decide = () => "undecided"
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* listen(actions, "a")
      yield* publish(actions, "1")
      yield* settle(state)
      assert.equal(count(state, "x/a/on0"), 0)
      assert.equal(waitingOf(state)["x/a/on0"]?.tries, 1)
      state.decide = () => "allowed"
      yield* after(state, 1_000)
    }),
  )
  assert.equal(count(state, "x/a/on0"), 1)
  assert.deepEqual(events(state), [])
})

test("a failed load of stored events is tried again by itself", async () => {
  const state = eventsWorld(event)
  state.handlers.set("x/a/on0", () => Effect.never)
  await loading(state, (actions) => Effect.andThen(listen(actions, "a"), publish(actions, "1")))
  state.handlers.set("x/a/on0", () => Effect.void)
  state.store.blind = true
  await loading(state, (actions) =>
    Effect.gen(function* () {
      yield* listen(actions, "a")
      assert.equal(count(state, "x/a/on0"), 1)
      state.store.blind = false
      // No refresh and no emit: the load repeats by itself.
      yield* after(state, 1_000)
    }),
  )
  assert.equal(count(state, "x/a/on0"), 2)
  assert.deepEqual(events(state), [])
})
