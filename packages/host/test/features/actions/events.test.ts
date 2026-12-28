import assert from "node:assert/strict"
import test from "node:test"
import { Deferred, Effect } from "effect"
import { fail } from "./behaviors.ts"
import { contribution, manifest, operation } from "./manifests.ts"
import { active, cause, withActions, world } from "./support.ts"
import type { Handler, World } from "./support.ts"
import type { TestActions as Actions } from "./support.ts"
import type { Cause } from "../../../src/features/plugin-instance/contracts/instance-factory.ts"

const choices = { revision: 1, picked: {}, order: {} }
const data = { type: "object", properties: { n: { type: "integer" } }, required: ["n"] } as const

const listener = (name: string, ...events: readonly string[]) =>
  manifest(`x/${name}`, {
    contributes: events.map((event, index) => contribution(`x/${name}/on${index}`, "observe", event)),
  })

const eventsWorld = (...ids: readonly string[]): World => {
  const state = world()
  state.events.push(...ids.map((id) => ({ id, data })))
  return state
}

// Every publication is another event: the same id would be one delivery.
const published = new Map<string, number>()
const publish = (actions: Actions, name: string, from: Cause = cause()) =>
  Effect.suspend(() => {
    const n = (published.get(name) ?? 0) + 1
    published.set(name, n)
    return actions.emit("team", { name, id: `${name}-${n}`, data: { n: 1 } }, from)
  })

/** Lets the workers run until the deliveries stop changing. */
const settle = (state: World) =>
  Effect.gen(function* () {
    let seen = -1
    while (seen !== state.journal.length + state.diagnostics.length) {
      seen = state.journal.length + state.diagnostics.length
      for (let turn = 0; turn < 50; turn += 1) {
        yield* Effect.yieldNow
      }
    }
  })

test("an emit is validated, queued and delivered with a child cause", async () => {
  const state = eventsWorld("acme/app/ping")
  const causes: Cause[] = []
  state.handlers.set("x/a/on0", (_invocation, from) => Effect.sync(() => void causes.push(from)))
  const outcome = await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* actions.refresh("team", active(listener("a", "acme/app/ping")), choices, new Set())
      const unknown = yield* Effect.flip(publish(actions, "acme/app/nothing"))
      const invalid = yield* Effect.flip(
        actions.emit("team", { name: "acme/app/ping", id: "1", data: { n: "x" } }, cause()),
      )
      yield* publish(actions, "acme/app/ping")
      yield* settle(state)
      return { unknown, invalid }
    }),
  )
  assert.equal(outcome.unknown.code, "unavailable")
  assert.equal(outcome.invalid.code, "failed")
  assert.deepEqual(outcome.invalid.detail, { reason: "invalid-input" })
  assert.deepEqual(state.journal, [`x/a/on0 {"id":"acme/app/ping-1","data":{"n":1}}`])
  assert.equal(causes[0]?.depth, 1)
  assert.equal(causes[0]?.root, "root-1")
  assert.notEqual(causes[0]?.activity, "activity-1")
  assert.deepEqual(causes[0]?.subject, cause().subject)
})

test("two plugins answering each other stop at `cascade-limit`, a third keeps working", async () => {
  const state = eventsWorld("acme/app/a", "acme/app/b", "acme/app/c")
  let third = 0
  state.handlers.set("x/c/on0", () => Effect.sync(() => void (third += 1)))
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      const answering =
        (event: string): Handler =>
        (_invocation, from) =>
          Effect.ignore(publish(actions, event, from))
      state.handlers.set("x/a/on0", answering("acme/app/b"))
      state.handlers.set("x/b/on0", answering("acme/app/a"))
      const installed = [listener("a", "acme/app/a"), listener("b", "acme/app/b"), listener("c", "acme/app/c")]
      yield* actions.refresh("team", active(...installed), choices, new Set())
      yield* publish(actions, "acme/app/a")
      yield* settle(state)
      yield* publish(actions, "acme/app/c", cause({ root: "root-2" }))
      yield* settle(state)
    }),
  )
  assert.equal(state.journal.filter((line) => !line.startsWith("x/c")).length, 1_000)
  assert.equal(third, 1)
  const limit = state.diagnostics.filter(({ code }) => code === "cascade-limit")
  assert.equal(limit.length, 1)
  assert.deepEqual(limit[0]?.detail, { plugins: ["x/a", "x/b"] })
})

test("the cascade counter of a root is dropped once nothing of it waits or runs", async () => {
  const state = eventsWorld("acme/app/ping")
  const many = listener("a", ...Array.from({ length: 600 }, () => "acme/app/ping"))
  for (const { id } of many.contributes) {
    state.handlers.set(id, () => Effect.void)
  }
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* actions.refresh("team", active(many), choices, new Set())
      yield* publish(actions, "acme/app/ping")
      yield* settle(state)
      yield* publish(actions, "acme/app/ping")
      yield* settle(state)
    }),
  )
  assert.equal(state.journal.length, 1_200)
  assert.deepEqual(state.diagnostics, [])
})

test("a full queue refuses a pair and admits its final slot after the original save acknowledgement", async () => {
  const original = eventsWorld("acme/app/ping", "acme/app/pair")
  let acknowledged = 0
  const state: World = { ...original, store: { ...original.store, save: async (record) => {
    const saved = await original.store.save(record)
    if (saved.saved) { acknowledged += 1 }
    return saved
  } } }
  const installed = [listener("a", "acme/app/ping", "acme/app/pair"), listener("b", "acme/app/pair")]
  const outcome = await withActions(state, (actions) =>
    Effect.gen(function* () {
      const gate = yield* Deferred.make<void>()
      state.handlers.set("x/a/on0", () => Deferred.await(gate))
      yield* actions.refresh("team", active(...installed), choices, new Set())
      yield* publish(actions, "acme/app/ping", cause({ root: "r0" }))
      yield* settle(state)
      for (let index = 1; index <= 999; index += 1) {
        yield* publish(actions, "acme/app/ping", cause({ root: `r${index}` }))
      }
      const refused = yield* Effect.flip(publish(actions, "acme/app/pair", cause({ root: "p" })))
      const before = state.journal.length
      assert.equal(acknowledged, 1_000, "every preceding emit has its original save ACK")
      yield* publish(actions, "acme/app/ping", cause({ root: "last" }))
      assert.equal(acknowledged, 1_001, "the one remaining delivery slot is admitted without a scheduler delay")
      yield* Deferred.succeed(gate, undefined)
      yield* settle(state)
      return { refused, before }
    }),
  )
  assert.equal(outcome.refused.code, "limited")
  assert.equal(outcome.before, 1)
  assert.equal(state.journal.filter((line) => line.startsWith("x/b/on0")).length, 0)
  assert.equal(state.journal.filter((line) => line.startsWith("x/a/on1")).length, 0)
  assert.equal(state.journal.length, 1_001)
})

test("deliveries of one contribution are one at a time and in order", async () => {
  const state = eventsWorld("acme/app/ping")
  let inside = 0
  let most = 0
  state.handlers.set("x/a/on0", () =>
    Effect.gen(function* () {
      inside += 1
      most = Math.max(most, inside)
      yield* Effect.yieldNow
      inside -= 1
    }),
  )
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* actions.refresh("team", active(listener("a", "acme/app/ping")), choices, new Set())
      for (let n = 1; n <= 10; n += 1) {
        yield* actions.emit("team", { name: "acme/app/ping", id: `${n}`, data: { n } }, cause())
      }
      yield* settle(state)
    }),
  )
  assert.equal(most, 1)
  assert.deepEqual(
    state.journal,
    Array.from({ length: 10 }, (_, index) => `x/a/on0 {"id":"${index + 1}","data":{"n":${index + 1}}}`),
  )
})

test("a failing, a denied and a stopped listener do not reach the others", async () => {
  const state = eventsWorld("acme/app/ping")
  state.handlers.set("x/a/on0", () => fail())
  state.handlers.set("x/b/on0", () => Effect.void)
  state.decide = ({ caller }) => (caller?.contribution === "x/c/on0" ? "denied" : "allowed")
  state.stopped.add("x/d")
  const installed = ["a", "b", "c", "d"].map((name) => listener(name, "acme/app/ping"))
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* actions.refresh("team", active(...installed), choices, new Set())
      yield* publish(actions, "acme/app/ping")
      yield* settle(state)
    }),
  )
  assert.deepEqual(state.journal.map((line) => line.split(" ")[0]).toSorted(), ["x/a/on0", "x/b/on0"])
  assert.deepEqual(state.diagnostics.map(({ code }) => code).toSorted(), ["observer-failed", "participant-denied"])
})

test("observers of an operation run after the result, with input and output", async () => {
  const state = world()
  const op = "acme/app/save"
  state.handlers.set("acme/app/h", () => Effect.succeed({ title: "done" }))
  state.handlers.set("x/o/p", () => Effect.never)
  const app = manifest("acme/app", {
    operations: [operation(op)],
    contributes: [contribution("acme/app/h", "handle", op)],
  })
  const observer = manifest("x/o", { contributes: [contribution("x/o/p", "observe", op)] })
  const result = await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* actions.refresh("team", active(app, observer), choices, new Set())
      const output = yield* actions.run({ area: "team", target: op, input: { title: "a" }, cause: cause() })
      yield* settle(state)
      return output
    }),
  )
  assert.deepEqual(result, { title: "done" })
  assert.equal(state.journal[1], `x/o/p {"input":{"title":"a"},"output":{"title":"done"}}`)
})

test("closing with deliveries in the queue leaves nothing running", async () => {
  const state = eventsWorld("acme/app/ping")
  let running = 0
  state.handlers.set("x/a/on0", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => void (running += 1)),
      () => Effect.never,
      () => Effect.sync(() => void (running -= 1)),
    ),
  )
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* actions.refresh("team", active(listener("a", "acme/app/ping")), choices, new Set())
      for (let n = 0; n < 5; n += 1) {
        yield* publish(actions, "acme/app/ping")
      }
      yield* settle(state)
      assert.equal(running, 1)
    }),
  )
  assert.equal(running, 0)
  assert.equal(state.journal.length, 1)
})
