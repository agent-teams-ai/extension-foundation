import assert from "node:assert/strict"
import test from "node:test"
import { CallError } from "@extension-foundation/core"
import type { Json, ManifestOperation, NeedUse } from "@extension-foundation/core"
import { Effect } from "effect"
import { InvalidValue, StorageFailed } from "../../../src/features/installations/index.ts"
import { CallFailed } from "../../../src/features/plugin-instance/index.ts"
import { contribution, instanceOf, operation, ports, why } from "./support.ts"
import type { Ctx } from "./support.ts"

const id = "acme/projects/c"
const signal = () => new AbortController().signal
const uses: readonly NeedUse[] = [{ id: "host/settings" }]
const failureOf = (promise: Promise<unknown>) =>
  promise.then(
    () => "returned",
    (error: unknown) => (error instanceof CallFailed || error instanceof CallError ? [error.code, error.retry] : "other"),
  )

test("ctx.settings holds the values read for the subject of the cause, frozen", async () => {
  const seen: unknown[] = []
  const instance = await instanceOf({
    contributes: [contribution({ uses })],
    ports: { settings: (key, subject) => Effect.sync(() => ({ who: `${key.plugin}:${subject.id}` })) },
    run: async (_input: Json, ctx: Ctx) => {
      seen.push(ctx["settings"], Object.isFrozen(ctx["settings"]))
      return null
    },
  })
  await instance.invoke(id, {}, why, signal())
  assert.deepEqual(seen, [{ who: "acme/projects:ann" }, true])
})

test("without host/settings or a setting in `on` the settings are not read", async () => {
  const instance = await instanceOf({
    contributes: [contribution({ uses: [{ id: "host/notify" }] })],
    run: async () => null,
  })
  await instance.invoke(id, {}, why, signal())
})

test("when the settings cannot be read the code is not started", async () => {
  let started = 0
  const failing = (failure: StorageFailed | InvalidValue) => instanceOf({
    contributes: [contribution({ uses })],
    ports: { settings: () => Effect.fail(failure) },
    run: async () => {
      started += 1
      return null
    },
  })
  const stored = await failing(new StorageFailed({ cause: new Error("down") }))
  assert.deepEqual(await failureOf(stored.invoke(id, {}, why, signal())), ["failed", "later"])
  const other = await failing(new InvalidValue({ target: "t", problems: [] }))
  assert.deepEqual(await failureOf(other.invoke(id, {}, why, signal())), ["failed", "never"])
  assert.equal(started, 0)
})

test("6: a setting in `on` is compared with the value of that setting", async () => {
  const target = "bob/history/list"
  const results: unknown[] = []
  const instance = await instanceOf({
    contributes: [contribution({ uses: [{ id: target, on: { project: { setting: "project" } } }] })],
    ports: {
      settings: () => Effect.succeed({ project: "p1" }),
      call: () => Effect.succeed("ok"),
    },
    run: async (input: Json, ctx: Ctx) => {
      results.push(await failureOf(ctx.call({ op: target }, input)))
      return null
    },
  })
  for (const input of [{ project: "p1" }, { project: "p2" }, {}]) {
    await instance.invoke(id, { input }, why, signal())
  }
  assert.deepEqual(results, ["returned", ["denied", "never"], ["denied", "never"]])
})

test("6: a secret in `on` allows nothing", async () => {
  const target = "bob/history/list"
  let answer: unknown
  const marker = { secret: true, name: "token" }
  const instance = await instanceOf({
    contributes: [contribution({ uses: [{ id: target, on: { project: { setting: "token" } } }] })],
    ports: { settings: () => Effect.succeed({ token: marker }), call: () => Effect.succeed("ok") },
    run: async (_input: Json, ctx: Ctx) => {
      answer = await failureOf(ctx.call({ op: target }, { project: marker }))
      return null
    },
  })
  await instance.invoke(id, { input: {} }, why, signal())
  assert.deepEqual(answer, ["denied", "never"])
})

test("7: a read-only operation reads a state and writes none", async () => {
  const own = { id: "acme/projects/selected" }
  const readOnly: ManifestOperation = { ...operation([]), readOnly: true }
  const seen: unknown[] = []
  let writes = 0
  const instance = await instanceOf({
    operations: [readOnly],
    ports: {
      states: {
        ...ports.states,
        read: () => Effect.succeed({ revision: 1, value: 5, activity: undefined }),
        write: (_ref, change) => Effect.sync(() => ({ revision: (writes += 1), value: change.value, activity: change.activity })),
      },
    },
    run: async (_input: Json, ctx: Ctx) => {
      seen.push(await ctx.state(own).read())
      for (const attempt of [ctx.state(own).set(1), ctx.state(own).update(() => 2)]) {
        seen.push(await attempt.then(() => "written", (error: unknown) =>
          error instanceof CallError ? [error.code, error.retry, error.detail] : "other"))
      }
      return null
    },
  })
  await instance.invoke(id, { input: {} }, why, signal())
  const refused = ["denied", "never", { reason: "read-only" }]
  assert.deepEqual(seen, [5, refused, refused])
  assert.equal(writes, 0)
})

test("7: a foreign operation is read-only as its caller declares it, and also when nobody says", async () => {
  const written = async (readOnly: boolean | undefined, action: "handle" | "replace") => {
    let writes = 0
    const instance = await instanceOf({
      contributes: [contribution({ action, target: "bob/history/list" })],
      ports: {
        states: {
          ...ports.states,
          write: (_ref, change) => Effect.sync(() => ({ revision: (writes += 1), value: change.value, activity: change.activity })),
        },
      },
      run: async (_input: Json, ctx: Ctx) => {
        await ctx.state({ id: "acme/projects/selected" }).set(1).catch(() => {})
        return null
      },
    })
    await instance.invoke(id, { input: {}, ...(readOnly === undefined ? {} : { readOnly }) }, why, signal())
    return writes
  }
  for (const action of ["handle", "replace"] as const) {
    assert.deepEqual([await written(false, action), await written(true, action), await written(undefined, action)], [1, 0, 0])
  }
})
