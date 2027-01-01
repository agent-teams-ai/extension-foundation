import assert from "node:assert/strict"
import test from "node:test"
import { CallError } from "@extension-foundation/core"
import type { Json, ManifestAction, NeedUse } from "@extension-foundation/core"
import { Effect } from "effect"
import { RevisionChanged, StorageFailed } from "../../../src/features/installations/index.ts"
import type { PluginStates, StateRef } from "../../../src/features/installations/index.ts"
import { CallFailed } from "../../../src/features/plugin-instance/index.ts"
import { barrier, contribution, instanceOf, operation, ports, why } from "./support.ts"
import type { Ctx } from "./support.ts"

const signal = () => new AbortController().signal
const id = "acme/projects/c"
const own = { id: "acme/projects/selected" }
const foreign = { id: "bob/history/last" }
const codeOf = (promise: Promise<unknown>) =>
  promise.then(
    () => "returned",
    (error: unknown) => (error instanceof CallError || error instanceof CallFailed ? error.code : "other"),
  )

function memoryStates(conflicts = 0) {
  const refs: StateRef[] = []
  let writes = 0
  let value: Json = 1
  let revision = 1
  const states: PluginStates = {
    ...ports.states,
    read: (ref) =>
      Effect.sync(() => {
        refs.push(ref)
        return { revision, value, activity: undefined }
      }),
    write: (ref, change) =>
      Effect.suspend(() => {
        writes += 1
        if (writes <= conflicts) {
          return Effect.fail(new RevisionChanged({ target: ref.state }))
        }
        value = change.value
        revision += 1
        return Effect.succeed({ revision, value, activity: change.activity })
      }),
  }
  return { states, refs, writes: () => writes }
}

test("ctx contains only what its contribution uses", async () => {
  let keys: string[] = []
  const instance = await instanceOf({
    contributes: [
      contribution({ uses: [{ id: "host/notify" }, { id: "acme/projects.read" }] }),
      contribution({ id: "acme/projects/other", uses: [{ id: "host/storage" }] }),
    ],
    run: async (_input: Json, ctx: Ctx) => {
      keys = Object.keys(ctx).sort()
      return null
    },
  })
  await instance.invoke(id, {}, why, signal())
  assert.deepEqual(keys, ["call", "can", "notify", "prepare", "projects", "signal", "state"])
})

test("the handler of an operation gets the uses of the operation if it has any", async () => {
  const seen: string[][] = []
  const given = {
    contributes: [contribution({ uses: [{ id: "host/notify" }] })],
    run: async (_input: Json, ctx: Ctx) => {
      seen.push(Object.keys(ctx).filter((name) => name === "notify" || name === "storage"))
      return null
    },
  }
  await (await instanceOf({ ...given, operations: [operation([{ id: "host/storage" }])] })).invoke(id, {}, why, signal())
  await (await instanceOf({ ...given, operations: [operation([])] })).invoke(id, {}, why, signal())
  assert.deepEqual(seen, [["storage"], ["notify"]])
})

test("a ctx kept by the plugin is unavailable after the call", async () => {
  let kept: Ctx | undefined
  const memory = memoryStates()
  const instance = await instanceOf({
    contributes: [contribution({ uses: [{ id: "host/notify" }] })],
    ports: { states: memory.states },
    run: async (_input: Json, ctx: Ctx) => {
      kept = ctx
      return null
    },
  })
  await instance.invoke(id, {}, why, signal())
  assert.ok(kept !== undefined)
  assert.equal(await codeOf(kept.notify(1)), "unavailable")
  assert.equal(await codeOf(kept.state(own).set(2)), "unavailable")
  assert.equal(memory.writes(), 0)
})

test("a plugin cannot change the object of its caller, nor the caller the result", async () => {
  const shared = { list: [1] }
  const returned = { list: [2] }
  let frozen = false
  const instance = await instanceOf({
    run: async (input: { list: number[] }) => {
      frozen = Object.isFrozen(input) && Object.isFrozen(input.list)
      assert.throws(() => input.list.push(9), TypeError)
      return returned
    },
  })
  const output = await instance.invoke(id, { input: shared }, why, signal())
  assert.deepEqual(shared, { list: [1] })
  assert.ok(frozen)
  assert.deepEqual(output, returned)
  assert.notEqual(output, returned)
})

test("after the signal a ctx call is unavailable and nothing is written, though run goes on", async () => {
  const gate = barrier()
  const finished = barrier()
  let calls = 0
  const codes: string[] = []
  const memory = memoryStates()
  const instance = await instanceOf({
    contributes: [contribution({ uses: [{ id: "host/notify" }] })],
    ports: {
      states: memory.states,
      call: () => {
        calls += 1
        return Effect.succeed(null)
      },
    },
    run: async (_input: Json, ctx: Ctx) => {
      await gate.wait()
      codes.push(await codeOf(ctx.state(own).set(2)), await codeOf(ctx.notify(1)))
      codes.push(await codeOf(ctx.state(own).update(() => 3)))
      void finished.wait()
      await new Promise(() => {})
    },
  })
  const controller = new AbortController()
  void instance.invoke(id, {}, why, controller.signal)
  await Effect.runPromise(gate.entered)
  controller.abort()
  gate.release()
  await Effect.runPromise(finished.entered)
  assert.deepEqual(codes, ["unavailable", "unavailable", "unavailable"])
  assert.equal(memory.writes(), 0)
  assert.equal(calls, 0)
})

test("a ctx call already waiting when the signal fires ends with cancelled", async () => {
  const gate = barrier()
  let code = ""
  const instance = await instanceOf({
    contributes: [contribution({ uses: [{ id: "host/notify" }] })],
    ports: { call: () => gate.block.pipe(Effect.as(null)) },
    run: async (_input: Json, ctx: Ctx) => {
      code = await codeOf(ctx.notify(1))
      return null
    },
  })
  const controller = new AbortController()
  const call = instance.invoke(id, {}, why, controller.signal)
  await Effect.runPromise(gate.entered)
  controller.abort()
  await call.catch(() => null)
  assert.equal(code, "cancelled")
  gate.release()
})

test("a nested call keeps the cause one level deeper and names the caller", async () => {
  const seen: unknown[] = []
  const instance = await instanceOf({
    contributes: [contribution({ uses: [{ id: "bob/history/list" }] })],
    ports: {
      call: (caller, target, input, { cause }) => {
        seen.push({ caller, target, input, cause })
        return Effect.succeed([1])
      },
    },
    run: async (_input: Json, ctx: Ctx) => ctx.call({ op: "bob/history/list" }, { of: 1 }),
  })
  assert.deepEqual(await instance.invoke(id, {}, why, signal()), [1])
  assert.deepEqual(seen, [
    { caller: { plugin: "acme/projects", version: "1.0.0", contribution: id }, target: "bob/history/list", input: { of: 1 }, cause: { ...why, depth: 3 } },
  ])
})

test("errors are translated once in each direction", async () => {
  const raised: unknown[] = []
  const instance = await instanceOf({
    contributes: [contribution({ uses: [{ id: "host/notify" }] })],
    ports: { call: () => Effect.fail(new CallFailed({ code: "denied", retry: "after-grant", detail: { of: 1 } })) },
    run: async (input: string, ctx: Ctx) => {
      if (input === "plain") {
        throw new Error("secret")
      }
      return ctx.notify(1).catch((error: unknown) => {
        raised.push(error)
        throw error
      })
    },
  })
  await assert.rejects(instance.invoke(id, { input: "coded" }, why, signal()), (error: unknown) => {
    assert.ok(error instanceof CallFailed)
    assert.deepEqual([error.code, error.retry, error.detail], ["denied", "after-grant", { of: 1 }])
    return true
  })
  assert.ok(raised[0] instanceof CallError)
  await assert.rejects(instance.invoke(id, { input: "plain" }, why, signal()), (error: unknown) => {
    assert.ok(error instanceof CallFailed)
    assert.deepEqual([error.code, error.retry, error.detail], ["failed", "never", undefined])
    return true
  })
})

test("own state needs no uses, another state is read only if declared and never written", async () => {
  const memory = memoryStates()
  const codes: string[] = []
  const run = async (_input: Json, ctx: Ctx) => {
    await ctx.state(own, "k").set(5)
    codes.push(String(await ctx.state(own).read()))
    codes.push(await codeOf(ctx.state(foreign).read()), await codeOf(ctx.state(foreign).set(1)))
    codes.push(await codeOf(ctx.state(foreign).update((value) => value)))
    return null
  }
  await (await instanceOf({ ports: { states: memory.states }, run })).invoke(id, {}, why, signal())
  assert.deepEqual(codes.splice(0), ["5", "unavailable", "unavailable", "unavailable"])
  const declared = await instanceOf({
    contributes: [contribution({ uses: [{ id: foreign.id }] })],
    ports: { states: memory.states },
    run,
  })
  await declared.invoke(id, {}, why, signal())
  assert.deepEqual(codes, ["5", "returned", "unavailable", "unavailable"])
  assert.deepEqual(memory.refs.at(-1), {
    key: { area: "w1", plugin: "bob/history" },
    state: foreign.id,
    subject: why.subject,
  })
})

test("a use bound with `on` opens no key of a foreign state; `every` and no `on` do", async () => {
  const run = async (_input: Json, ctx: Ctx) => codeOf(ctx.state(foreign, { project: "p2" }).read())
  const readWith = async (...uses: NeedUse[]) => {
    const memory = memoryStates()
    const instance = await instanceOf({
      contributes: [contribution({ uses })],
      ports: { states: memory.states },
      run,
    })
    const answer = await instance.invoke(id, { input: { project: "p1" } }, why, signal())
    return [answer, memory.refs.length]
  }
  const bound = { id: foreign.id, on: { project: "project" } }
  assert.deepEqual(await readWith(bound), ["unavailable", 0])
  assert.deepEqual(await readWith({ id: foreign.id, on: "every" }), ["returned", 1])
  assert.deepEqual(await readWith(bound, { id: foreign.id }), ["returned", 1])
})

test("update retries a changed revision at most 16 times", async () => {
  const update = async (_input: Json, ctx: Ctx) => ctx.state(own).update((value) => Number(value) + 1)
  const busy = memoryStates(3)
  const first = await instanceOf({ ports: { states: busy.states }, run: update })
  assert.equal(await first.invoke(id, {}, why, signal()), 2)
  assert.equal(busy.writes(), 4)
  const stuck = memoryStates(100)
  const second = await instanceOf({ ports: { states: stuck.states }, run: update })
  await assert.rejects(second.invoke(id, {}, why, signal()), (error: unknown) => {
    assert.ok(error instanceof CallFailed)
    assert.deepEqual([error.code, error.retry], ["failed", "later"])
    return true
  })
  assert.equal(stuck.writes(), 16)
})

test("a storage failure is failed", async () => {
  const instance = await instanceOf({
    ports: { states: { ...ports.states, read: () => Effect.fail(new StorageFailed({ cause: "disk" })) } },
    run: async (_input: Json, ctx: Ctx) => ctx.state(own).read(),
  })
  assert.equal(await codeOf(instance.invoke(id, {}, why, signal())), "failed")
})

test("a file is loaded once, a failed load is tried again", async () => {
  let loads = 0
  const instance = await instanceOf({
    load: async () => {
      loads += 1
      if (loads === 1) {
        throw new Error("not yet")
      }
      return { run: async () => null }
    },
  })
  assert.equal(await codeOf(instance.invoke(id, {}, why, signal())), "failed")
  assert.equal(await codeOf(instance.invoke(id, {}, why, signal())), "returned")
  assert.equal(await codeOf(instance.invoke(id, {}, why, signal())), "returned")
  assert.equal(loads, 2)
})

test("every action gets its own arguments and an unknown contribution is unavailable", async () => {
  const seen: number[] = []
  const actions = ["handle", "check", "replace", "wrap", "observe", "add"] as const
  const instance = await instanceOf({
    contributes: actions.map((action) =>
      contribution({ id: `acme/projects/${action}`, action, target: action === "add" ? "host/schedule" : "acme/projects/list" }),
    ),
    run: async (...args: unknown[]) => {
      seen.push(args.length)
      return null
    },
  })
  for (const action of actions) {
    await instance.invoke(`acme/projects/${action}`, { input: 1, next: async (input) => input }, why, signal())
  }
  assert.deepEqual(seen, [2, 2, 2, 3, 2, 1])
  assert.equal(await codeOf(instance.invoke("acme/projects/none", {}, why, signal())), "unavailable")
})

test("next is a copy in both directions and unavailable after the call", async () => {
  let kept: ((input: Json) => Promise<Json>) | undefined
  const seen: unknown[] = []
  const given = { of: [1] }
  const instance = await instanceOf({
    contributes: [contribution({ action: "wrap" })],
    run: async (_input: Json, next: (input: Json) => Promise<Json>) => {
      kept = next
      return next(given)
    },
  })
  await instance.invoke(id, { input: 1, next: async (input) => (seen.push(input), input) }, why, signal())
  assert.notEqual(seen[0], given)
  assert.ok(kept !== undefined)
  assert.equal(await codeOf(kept(1)), "unavailable")
})

test("a nested call is bound to the object of the outer one", async () => {
  const list = "bob/history/list"
  let calls = 0
  // `wrap` has `next` before `ctx`; `handle` does not.
  const run = async (input: { projectId: string }, ctx: Ctx) => {
    const attempts = [{ project: input.projectId }, { project: "other" }, {}]
    const codes = []
    for (const sent of attempts) {
      codes.push(await codeOf(ctx.call({ op: list }, sent)))
    }
    return codes
  }
  const codesFor = async (uses: readonly NeedUse[], action: ManifestAction, given: Json) => {
    const instance = await instanceOf({
      contributes: [contribution({ action, uses })],
      ports: {
        call: () => {
          calls += 1
          return Effect.succeed(null)
        },
        // Read because `on` names a setting; the setting is not there.
        settings: () => Effect.succeed({}),
      },
      run,
    })
    return instance.invoke(id, { input: given, next: async (value) => value }, why, signal())
  }
  const bound = { id: list, on: { project: "projectId" } }
  const input = { projectId: "p1" }
  assert.deepEqual(await codesFor([bound], "handle", input), ["returned", "denied", "denied"])
  assert.equal(calls, 1)
  assert.deepEqual(await codesFor([{ id: list, on: "every" }], "handle", input), ["returned", "returned", "returned"])
  assert.deepEqual(await codesFor([{ id: list, only: {} }], "handle", input), ["returned", "returned", "returned"])
  assert.deepEqual(await codesFor([{ id: list, on: { project: { setting: "p" } } }], "handle", input), ["denied", "denied", "denied"])
})

test("an observer of an operation is bound to its input, a listener of an event to nothing", async () => {
  const list = "bob/history/list"
  const codes: string[] = []
  const instance = await instanceOf({
    contributes: [contribution({ action: "observe", uses: [{ id: list, on: { project: "projectId" } }] })],
    ports: { call: () => Effect.succeed(null) },
    run: async (_input: Json, ctx: Ctx) => {
      codes.push(await codeOf(ctx.call({ op: list }, { project: "p1" })))
      return null
    },
  })
  await instance.invoke(id, { input: { input: { projectId: "p1" }, output: null } }, why, signal())
  await instance.invoke(id, { input: { id: "e", data: { projectId: "p1" } } }, why, signal())
  assert.deepEqual(codes, ["returned", "denied"])
})

test("changing the copy of the outer input does not move the binding, and the refusal says why", async () => {
  const list = "bob/history/list"
  let refusal: unknown
  const instance = await instanceOf({
    contributes: [contribution({ uses: [{ id: list, on: { project: "projectId" } }] })],
    run: async (input: { projectId: string }, ctx: Ctx) => {
      const changed = { ...input, projectId: "p2" }
      refusal = await ctx.call({ op: list }, { project: changed.projectId }).catch((error: unknown) => error)
      return null
    },
  })
  await instance.invoke(id, { input: { projectId: "p1" } }, why, signal())
  assert.ok(refusal instanceof CallError)
  assert.deepEqual([refusal.code, refusal.retry, refusal.detail], ["denied", "never", { reason: "not-bound", target: list }])
})

test("code is not started when the signal fires while its file loads", async () => {
  const gate = barrier()
  let ran = 0
  const instance = await instanceOf({
    load: async () => {
      await gate.wait()
      return {
        run: async () => {
          ran += 1
        },
      }
    },
  })
  const controller = new AbortController()
  const call = codeOf(instance.invoke(id, {}, why, controller.signal))
  await Effect.runPromise(gate.entered)
  controller.abort()
  gate.release()
  assert.equal(await call, "unavailable")
  assert.equal(ran, 0)
})

test("a nested call nobody awaits is interrupted when run ends", async () => {
  let interrupted = 0
  const instance = await instanceOf({
    contributes: [contribution({ uses: [{ id: "host/notify" }] })],
    ports: {
      call: () =>
        Effect.never.pipe(
          Effect.onInterrupt(() =>
            Effect.sync(() => {
              interrupted += 1
            }),
          ),
        ),
    },
    run: async (_input: Json, ctx: Ctx) => {
      void ctx.notify(1).catch(() => {})
      return 1
    },
  })
  assert.equal(await instance.invoke(id, {}, why, signal()), 1)
  assert.equal(interrupted, 1)
})

test("a call lasts until a write in flight has settled", async () => {
  const gate = barrier()
  let written = false
  const states: PluginStates = {
    ...ports.states,
    write: () =>
      gate.block.pipe(
        Effect.andThen(
          Effect.sync(() => {
            written = true
            return { revision: 1, value: null, activity: undefined }
          }),
        ),
      ),
  }
  const instance = await instanceOf({
    ports: { states },
    run: async (_input: Json, ctx: Ctx) => {
      void ctx.state(own).set(1)
      return 1
    },
  })
  let ended = false
  const call = instance.invoke(id, {}, why, signal()).then(() => {
    ended = true
  })
  await Effect.runPromise(gate.entered)
  await new Promise(setImmediate)
  assert.equal(ended, false)
  gate.release()
  await call
  assert.ok(written)
})

test("a wrapper waiting for next ends with cancelled when the signal fires", async () => {
  const gate = barrier()
  let code = ""
  const instance = await instanceOf({
    contributes: [contribution({ action: "wrap" })],
    run: async (input: Json, next: (value: Json) => Promise<Json>) => {
      code = await codeOf(next(input))
      return null
    },
  })
  const controller = new AbortController()
  const call = instance.invoke(id, { input: 1, next: async () => (await gate.wait(), 1) }, why, controller.signal)
  await Effect.runPromise(gate.entered)
  controller.abort()
  await call.catch(() => null)
  assert.equal(code, "cancelled")
  gate.release()
})

test("a limited use opens no state of another plugin", async () => {
  const memory = memoryStates()
  const instance = await instanceOf({
    contributes: [contribution({ uses: [{ id: foreign.id, only: {} }] })],
    ports: { states: memory.states },
    run: async (_input: Json, ctx: Ctx) => codeOf(ctx.state(foreign).read()),
  })
  assert.equal(await instance.invoke(id, {}, why, signal()), "unavailable")
  assert.equal(memory.refs.length, 0)
})

test("a call or `next` nobody awaits or catches does not reject unhandled", async () => {
  const instance = await instanceOf({
    contributes: [contribution({ action: "wrap", uses: [{ id: "host/notify" }] })],
    ports: { call: () => Effect.never },
    run: async (input: Json, next: (value: Json) => Promise<Json>, ctx: Ctx) => {
      void ctx.notify(1)
      void next(input)
      return 1
    },
  })
  const next = async (): Promise<Json> => {
    throw new Error("x")
  }
  assert.equal(await instance.invoke(id, { input: 1, next }, why, signal()), 1)
  await new Promise(setImmediate)
})

test("an update waiting on its read writes nothing once the signal has fired", async () => {
  const gate = barrier()
  const memory = memoryStates()
  const instance = await instanceOf({
    ports: {
      states: { ...memory.states, read: (ref) => gate.block.pipe(Effect.andThen(memory.states.read(ref))) },
    },
    run: async (_input: Json, ctx: Ctx) => ctx.state(own).update(() => 2),
  })
  const controller = new AbortController()
  const call = codeOf(instance.invoke(id, {}, why, controller.signal))
  await Effect.runPromise(gate.entered)
  controller.abort()
  gate.release()
  await call
  assert.equal(memory.writes(), 0)
})

test("a state of another plugin is read through `readForeign`, as the contribution; its refusal is a CallError", async () => {
  const asked: unknown[] = []
  const answers = [Effect.succeed("theirs"), Effect.fail(new CallFailed({ code: "denied", retry: "after-grant" }))]
  const instance = await instanceOf({
    contributes: [contribution({ uses: [{ id: foreign.id }] })],
    ports: {
      readForeign: (caller, state, itemKey, cause) => {
        asked.push({ caller, state, itemKey, cause })
        return answers.shift() ?? Effect.die(new Error("unexpected read"))
      },
    },
    run: async (_input: Json, ctx: Ctx) => {
      const read = await ctx.state(foreign, "k").read()
      const error = await ctx.state(foreign).read().then(() => undefined, (failure: unknown) => failure)
      assert.ok(error instanceof CallError)
      return [read, error.code, error.retry]
    },
  })
  assert.deepEqual(await instance.invoke(id, {}, why, signal()), ["theirs", "denied", "after-grant"])
  const caller = { plugin: "acme/projects", version: "1.0.0", contribution: id }
  assert.deepEqual(asked, [
    { caller, state: foreign.id, itemKey: "k", cause: why },
    { caller, state: foreign.id, itemKey: undefined, cause: why },
  ])
})
