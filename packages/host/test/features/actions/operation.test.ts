import assert from "node:assert/strict"
import test from "node:test"
import type { ManifestOperation } from "@extension-foundation/core"
import { Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { answer, callNext, fail, prefixing, titled } from "./behaviors.ts"
import { contribution, manifest, operation } from "./manifests.ts"
import { active, cause, withActions, world } from "./support.ts"
import type { AccessRequest } from "../../../src/features/access/contracts/access.ts"
import type { Handler, World } from "./support.ts"

const op = "acme/app/save"
const input = { title: "a" }

const app = (extra: Partial<ManifestOperation> = {}) =>
  manifest("acme/app", {
    operations: [operation(op, extra)],
    contributes: [contribution("acme/app/h", "handle", op)],
  })

const plugin = (name: string, action: "check" | "wrap" | "observe" | "replace") =>
  manifest(`x/${name}`, { contributes: [contribution(`x/${name}/p`, action, op)] })

const setup = (handlers: Readonly<Record<string, Handler>>) => {
  const state = world()
  state.handlers.set("acme/app/h", (invocation) => Effect.succeed({ title: `saved:${titled(invocation.input)}` }))
  for (const [id, handler] of Object.entries(handlers)) {
    state.handlers.set(id, handler)
  }
  return state
}

const call = (state: World, manifests: readonly ReturnType<typeof manifest>[], picked: Record<string, string> = {}) =>
  withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* actions.refresh("team", active(...manifests), { revision: 1, picked, order: {} }, new Set())
      return yield* Effect.exit(actions.run({ area: "team", target: op, input, cause: cause() }))
    }),
  )

/** The output of a success, or the code and detail of a refusal. */
const value = async (state: World, manifests: readonly ReturnType<typeof manifest>[]) => {
  const exit = await call(state, manifests)
  if (exit._tag === "Failure") {
    const { code, retry, detail } = Effect.runSync(Effect.flip(Effect.failCause(exit.cause)))
    return { code, retry, detail, output: undefined }
  }
  return { code: undefined, retry: undefined, detail: undefined, output: exit.value }
}

const originals = (state: World) => state.journal.filter((line) => line.startsWith("acme/app/h ")).length
const codes = (state: World) => state.diagnostics.map(({ code }) => code)

interface Row {
  readonly name: string
  readonly wrapper: Handler
  readonly lenient: { readonly output: string; readonly journal: readonly string[]; readonly codes: readonly string[] }
  readonly strict: { readonly output?: string; readonly journal: readonly string[]; readonly codes: readonly string[] }
}

const first = `x/w/p {"title":"a"}`
const original = (title: string) => `acme/app/h {"title":"${title}"}`

const rows: readonly Row[] = [
  {
    name: "1: throws before `next`",
    wrapper: () => fail(),
    lenient: { output: "saved:a", journal: [first, original("a")], codes: ["wrapper-skipped"] },
    strict: { journal: [first], codes: [] },
  },
  {
    name: "2: returns without `next`",
    wrapper: answer({ title: "mine" }),
    lenient: { output: "saved:a", journal: [first, original("a")], codes: ["wrapper-skipped"] },
    strict: { journal: [first], codes: [] },
  },
  {
    name: "3: passes a bad input to `next`",
    wrapper: (invocation) => callNext(invocation, { title: 1 }),
    lenient: { output: "saved:a", journal: [first, original("a")], codes: ["wrapper-skipped"] },
    strict: { journal: [first], codes: [] },
  },
  {
    name: "4: throws after `next`",
    wrapper: (invocation) => Effect.andThen(callNext(invocation, { title: "b" }), fail()),
    lenient: { output: "saved:b", journal: [first, original("b")], codes: ["wrapper-failed"] },
    strict: { output: "saved:b", journal: [first, original("b")], codes: ["wrapper-failed"] },
  },
  {
    name: "5: calls `next` twice",
    wrapper: (invocation) =>
      Effect.tap(callNext(invocation, { title: "b" }), () => Effect.ignore(callNext(invocation, { title: "c" }))),
    lenient: { output: "saved:b", journal: [first, original("b")], codes: ["next-called-twice"] },
    strict: { output: "saved:b", journal: [first, original("b")], codes: ["next-called-twice"] },
  },
]

for (const row of rows) {
  for (const strict of [false, true]) {
    test(`wrapper ${row.name}, ${strict ? "strict" : "not strict"}`, async () => {
      const state = setup({ "x/w/p": row.wrapper })
      const manifests = [app(strict ? { onWrapError: "stop" } : {}), plugin("w", "wrap")]
      const expected = strict ? row.strict : row.lenient
      const result = await value(state, manifests)
      if (expected.output === undefined) {
        assert.equal(result.code, "failed")
        assert.deepEqual(result.detail, { reason: "wrapper-failed" })
        assert.equal(originals(state), 0)
      } else {
        assert.deepEqual(result.output, { title: expected.output })
        assert.equal(originals(state), 1)
      }
      assert.deepEqual(state.journal, expected.journal)
      assert.deepEqual(codes(state), expected.codes)
    })
  }
}

for (const strict of [false, true]) {
  const name = strict ? "strict" : "not strict"
  test(`wrapper 6: a caught refusal does not reach success, ${name}`, async () => {
    const state = setup({
      "x/c/p": answer({ refuse: "no" }),
      "x/w/p": (invocation) =>
        Effect.catch(callNext(invocation, { title: "a" }), () => Effect.succeed({ title: "fine" })),
    })
    const manifests = [app(strict ? { onWrapError: "stop" } : {}), plugin("w", "wrap"), plugin("c", "check")]
    const result = await value(state, manifests)
    assert.equal(result.code, "failed")
    assert.deepEqual(result.detail, { reason: "refused", refusals: [{ contribution: "x/c/p", text: "no" }] })
    assert.equal(originals(state), 0)
    assert.deepEqual(state.journal, [first, `x/c/p {"title":"a"}`])
  })

  test(`wrapper 7: a hang before \`next\` is a timeout of the whole operation, ${name}`, async () => {
    const state = setup({})
    const manifests = [app(strict ? { onWrapError: "stop" } : {}), plugin("w", "wrap")]
    const error = await withActions(state, (actions) =>
      Effect.gen(function* () {
        const entered = yield* Deferred.make<void>()
        state.handlers.set("x/w/p", () => Effect.andThen(Deferred.succeed(entered, undefined), Effect.never))
        yield* actions.refresh("team", active(...manifests), { revision: 1, picked: {}, order: {} }, new Set())
        const fiber = yield* Effect.forkChild(Effect.flip(actions.run({ area: "team", target: op, input, cause: cause() })))
        yield* Deferred.await(entered)
        yield* TestClock.adjust("10 seconds")
        return yield* Fiber.join(fiber)
      }),
    )
    assert.equal(error.code, "timeout")
    assert.deepEqual(error.detail, { contributions: ["x/w/p"] })
    assert.equal(originals(state), 0)
    assert.deepEqual(state.journal, [first])
  })
}

for (const caller of ["x/caller", undefined]) {
  test(`a wrapper cannot move the call to what is forbidden for ${caller ?? "a person"}`, async () => {
    const state = setup({ "x/w/p": (invocation) => callNext(invocation, { title: "secret" }) })
    const asked: AccessRequest[] = []
    state.decide = (request) => {
      if (request.takesPart !== undefined) {
        return "allowed"
      }
      asked.push(request)
      return titled(request.input) === "secret" ? "denied" : "allowed"
    }
    const request = { area: "team", target: op, input, cause: cause(), ...(caller === undefined ? {} : { caller: { plugin: caller, version: "1.0.0", contribution: `${caller}/c` } }) }
    const error = await withActions(state, (actions) =>
      Effect.gen(function* () {
        yield* actions.refresh("team", active(app(), plugin("w", "wrap")), { revision: 1, picked: {}, order: {} }, new Set())
        return yield* Effect.flip(actions.run(request))
      }),
    )
    assert.equal(error.code, "denied")
    assert.equal(originals(state), 0)
    assert.deepEqual(asked, [{ ...request, input: { title: "secret" } }])
  })
}

test("a participant refused on the changed input is skipped, the call goes on", async () => {
  const state = setup({
    "x/w/p": (invocation) => callNext(invocation, { title: "b" }),
    "x/c/p": answer({ refuse: "no" }),
    "x/r/p": answer({ title: "replaced" }),
  })
  state.decide = ({ caller, input: seen }) =>
    ["x/c/p", "x/r/p"].includes(caller?.contribution ?? "") && titled(seen) === "b" ? "denied" : "allowed"
  const manifests = [app(), plugin("w", "wrap"), plugin("c", "check"), plugin("r", "replace")]
  const exit = await withActions(state, (actions) =>
    Effect.gen(function* () {
      const picked = { [op]: "x/r/p" }
      yield* actions.refresh("team", active(...manifests), { revision: 1, picked, order: {} }, new Set())
      return yield* actions.run({ area: "team", target: op, input, cause: cause() })
    }),
  )
  assert.deepEqual(exit, { title: "saved:b" })
  assert.deepEqual(state.journal, [first, original("b")])
  assert.deepEqual(codes(state), ["participant-denied", "participant-denied"])
})

test("wrappers nest, the first one outermost", async () => {
  const state = setup({ "x/a/p": prefixing("A"), "x/b/p": prefixing("B") })
  const result = await value(state, [app(), plugin("b", "wrap"), plugin("a", "wrap")])
  assert.deepEqual(result.output, { title: "saved:BAa<B<A" })
  assert.deepEqual(state.journal, [first.replace("x/w", "x/a"), `x/b/p {"title":"Aa"}`, original("BAa")])
})

test("a broken check and a refusing check are both reported", async () => {
  const state = setup({ "x/a/p": () => fail(), "x/b/p": answer({ refuse: "too short" }) })
  const result = await value(state, [app(), plugin("a", "check"), plugin("b", "check")])
  assert.equal(result.code, "failed")
  assert.deepEqual(result.detail, {
    reason: "refused",
    refusals: [
      { contribution: "x/a/p", text: "check failed" },
      { contribution: "x/b/p", text: "too short" },
    ],
  })
  assert.equal(originals(state), 0)
  assert.deepEqual(codes(state), ["check-failed"])
})

test("a wrapper result of the wrong shape is replaced by what `next` returned", async () => {
  const state = setup({
    "x/w/p": (invocation) => Effect.andThen(callNext(invocation, { title: "a" }), Effect.succeed({ title: 5 })),
  })
  const result = await value(state, [app(), plugin("w", "wrap")])
  assert.deepEqual(result.output, { title: "saved:a" })
  assert.deepEqual(codes(state), ["bad-wrapper-result"])
})

test("a participant without a grant is skipped, a denied handler refuses the call", async () => {
  const state = setup({ "x/c/p": answer({ refuse: "no" }) })
  state.decide = ({ caller }) => (caller?.contribution === "x/c/p" ? "denied" : "allowed")
  assert.deepEqual((await value(state, [app(), plugin("c", "check")])).output, { title: "saved:a" })
  assert.deepEqual(codes(state), ["participant-denied"])
  state.decide = ({ caller }) => (caller?.contribution === "acme/app/h" ? "denied" : "allowed")
  const refused = await value(state, [app()])
  assert.deepEqual([refused.code, refused.retry], ["denied", "never"])
})

test("an operation nobody answers is described and refused; an unknown one is neither", async () => {
  const state = setup({})
  const silent = manifest("acme/app", { operations: [operation(op, { long: true })] })
  const result = await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* actions.refresh("team", active(silent), { revision: 1, picked: {}, order: {} }, new Set())
      const refused = yield* Effect.flip(actions.run({ area: "team", target: op, input, cause: cause() }))
      return { refused, known: actions.describe("team", op), unknown: actions.describe("team", "acme/app/other") }
    }),
  )
  assert.equal(result.refused.code, "unavailable")
  assert.equal(result.known?.long, true)
  assert.equal(result.unknown, undefined)
})

test("a chosen replacement answers until the plugin is disabled, then the original again", async () => {
  const state = setup({ "x/r/p": answer({ title: "replaced" }) })
  const picked = { [op]: "x/r/p" }
  const run = (manifests: readonly ReturnType<typeof manifest>[]) =>
    withActions(state, (actions) =>
      Effect.gen(function* () {
        const results = []
        for (const installed of [manifests, [app()], manifests]) {
          yield* actions.refresh("team", active(...installed), { revision: 1, picked, order: {} }, new Set())
          results.push(yield* actions.run({ area: "team", target: op, input, cause: cause() }))
        }
        return results
      }),
    )
  assert.deepEqual(await run([app(), plugin("r", "replace")]), [
    { title: "replaced" },
    { title: "saved:a" },
    { title: "replaced" },
  ])
})

for (const [kind, answerer] of [["handler", "acme/app/h"], ["replacement", "x/r/p"]] as const) {
  test(`a wrong output of a ${kind} is refused: one run, no observer, no wrapper can hide it`, async () => {
    const state = setup({
      [answerer]: answer({ title: 5 }),
      "x/w/p": (invocation) =>
        Effect.catch(callNext(invocation, { title: "a" }), () => Effect.succeed({ title: "fine" })),
      "x/o/p": answer(null),
    })
    const manifests = [app(), plugin("w", "wrap"), plugin("o", "observe"), plugin("r", "replace")]
    const error = await withActions(state, (actions) =>
      Effect.gen(function* () {
        const picked: Record<string, string> = kind === "replacement" ? { [op]: answerer } : {}
        yield* actions.refresh("team", active(...manifests), { revision: 1, picked, order: {} }, new Set())
        const failure = yield* Effect.flip(actions.run({ area: "team", target: op, input, cause: cause() }))
        for (let turn = 0; turn < 50; turn += 1) {
          yield* Effect.yieldNow
        }
        return failure
      }),
    )
    assert.equal(error.code, "failed")
    assert.equal(error.retry, "never")
    assert.deepEqual(error.detail, { reason: "invalid-output", contribution: answerer })
    assert.deepEqual(state.journal, [first, `${answerer} {"title":"a"}`])
  })
}

test("a refused handler gives its own retry, a refused wrapper is skipped", async () => {
  for (const retry of ["after-grant", "never"] as const) {
    const refusal = retry === "never" ? "denied" : retry
    const state = setup({})
    state.decide = ({ caller }) => (caller?.contribution === "acme/app/h" ? refusal : "allowed")
    const error = await value(state, [app()])
    assert.deepEqual([error.code, error.retry], ["denied", retry])
    const wrapped = setup({ "x/w/p": prefixing("W") })
    wrapped.decide = ({ caller }) => (caller?.contribution === "x/w/p" ? refusal : "allowed")
    assert.deepEqual((await value(wrapped, [app(), plugin("w", "wrap")])).output, { title: "saved:a" })
    assert.ok(wrapped.journal.every((line) => !line.startsWith("x/w/p ")))
    assert.deepEqual(codes(wrapped), ["participant-denied"])
  }
})

test("the answerer is told whether the operation is declared read-only", async () => {
  const told = async (extra: Partial<ManifestOperation>) => {
    const seen: unknown[] = []
    const state = setup({
      "acme/app/h": (invocation) => Effect.sync(() => {
        seen.push(invocation.readOnly)
        return { title: "a" }
      }),
    })
    await withActions(state, (actions) => Effect.gen(function* () {
      yield* actions.refresh("team", active(app(extra)), { revision: 1, picked: {}, order: {} }, new Set())
      yield* actions.run({ area: "team", target: op, input, cause: cause() })
    }))
    return seen
  }
  assert.deepEqual([await told({}), await told({ readOnly: true })], [[false], [true]])
})
