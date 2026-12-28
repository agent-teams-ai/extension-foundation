import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import type { AccessRequest } from "../../../src/features/access/contracts/access.ts"
import { answer, callNext, titled } from "./behaviors.ts"
import { app, codes, input, op, plugin, refresh, request, runs, settle, setup } from "./scene.ts"
import { withActions } from "./support.ts"
import type { Handler, World } from "./support.ts"

const passing: Handler = (invocation) => callNext(invocation, { title: titled(invocation.input) })
const changing: Handler = (invocation) => callNext(invocation, { title: "secret" })
const manifests = [app(), plugin("a", "wrap"), plugin("b", "wrap")]

const forbid = (state: World, ...targets: readonly string[]) => {
  state.decide = ({ caller, input }) =>
    targets.includes(caller?.contribution ?? "") && titled(input) === "secret" ? "denied" : "allowed"
}

const call = (state: World, installed = manifests) =>
  withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* refresh(actions, ...installed)
      return yield* Effect.exit(actions.run(request()))
    }),
  )

const output = (exit: Awaited<ReturnType<typeof call>>) => (exit._tag === "Success" ? exit.value : undefined)

test("an inner wrapper without a grant for the changed input does not run", async () => {
  const state = setup({ "x/a/p": changing, "x/b/p": passing })
  forbid(state, "x/b/p")
  assert.deepEqual(output(await call(state)), { title: "saved:secret" })
  assert.deepEqual(runs(state, "x/b/p"), [])
  assert.deepEqual(codes(state), ["participant-denied"])
})

for (const [who, denied, changer] of [
  ["the wrapper that changes the input", "x/a/p", "x/a/p"],
  ["a wrapper outside of it", "x/a/p", "x/b/p"],
] as const) {
  test(`${who} may not see the object: the change is dropped`, async () => {
    const state = setup({ "x/a/p": passing, "x/b/p": passing, [changer]: changing })
    forbid(state, denied)
    assert.deepEqual(output(await call(state)), { title: "saved:a" })
    assert.deepEqual(runs(state, "acme/app/h"), [`acme/app/h {"title":"a"}`])
    assert.equal(codes(state)[0], "participant-denied")
    assert.equal(state.diagnostics[0]?.contribution, denied)
  })

  test(`${who} may not see the object, strict: the operation does not start`, async () => {
    const state = setup({ "x/a/p": passing, "x/b/p": passing, [changer]: changing })
    forbid(state, denied)
    const exit = await call(state, [app({ onWrapError: "stop" }), plugin("a", "wrap"), plugin("b", "wrap")])
    assert.equal(exit._tag, "Failure")
    assert.deepEqual(runs(state, "acme/app/h"), [])
  })
}

test("preflight and live decisions keep each participant's identity; a failing decision is a refusal", async () => {
  const state = setup({ "x/a/p": passing, "x/c/p": answer(true) })
  const asked: AccessRequest[] = []
  const phases: string[] = []
  state.decide = (decision) => {
    asked.push(decision)
    phases.push(`${decision.caller?.contribution}:${state.journal.length}`)
    if (decision.caller?.contribution === "x/a/p") {
      throw new Error("no access service")
    }
    return "allowed"
  }
  const installed = [app(), plugin("a", "wrap"), plugin("c", "check")]
  assert.deepEqual(output(await call(state, installed)), { title: "saved:a" })
  // Preflight refuses before chain effects; live decisions run again at each admitted code entry.
  assert.deepEqual(phases, ["acme/app/h:0", "x/c/p:0", "x/a/p:0", "x/c/p:0", "acme/app/h:1"])
  // Every decision keeps the same target, effective input and contribution identity.
  assert.deepEqual(asked.map(({ input: given }) => given), [input, input, input, input, input])
  const contribution = (name: string, id: string) => ({ plugin: name, version: "1.0.0", contribution: id })
  assert.deepEqual(asked.map(({ target, takesPart, caller }) => ({ target, takesPart, caller }))
    .toSorted((left, right) => ((left.caller?.plugin ?? "") < (right.caller?.plugin ?? "") ? -1 : 1)), [
    { target: op, takesPart: true, caller: contribution("acme/app", "acme/app/h") },
    { target: op, takesPart: true, caller: contribution("acme/app", "acme/app/h") },
    { target: op, takesPart: true, caller: contribution("x/a", "x/a/p") },
    { target: op, takesPart: true, caller: contribution("x/c", "x/c/p") },
    { target: op, takesPart: true, caller: contribution("x/c", "x/c/p") },
  ])
  assert.deepEqual(runs(state, "x/a/p"), [])
  assert.deepEqual(runs(state, "x/c/p"), [`x/c/p {"title":"a"}`])
  assert.deepEqual(runs(state, "acme/app/h"), [`acme/app/h {"title":"a"}`])
  assert.deepEqual(codes(state), ["participant-denied"])
})

test("a preflight refusal of the answerer precedes every wrapper and check effect", async () => {
  const state = setup({ "x/a/p": passing, "x/c/p": answer(true) })
  state.decide = ({ caller }) => caller?.contribution === "acme/app/h" ? "denied" : "allowed"
  const exit = await call(state, [app(), plugin("a", "wrap"), plugin("c", "check")])
  assert.equal(exit._tag, "Failure")
  assert.deepEqual(state.journal, [])
})

test("a wrapper without any grant never runs", async () => {
  const state = setup({ "x/a/p": changing })
  state.decide = ({ caller }) => (caller?.contribution === "x/a/p" ? "denied" : "allowed")
  assert.deepEqual(output(await call(state, [app(), plugin("a", "wrap")])), { title: "saved:a" })
  assert.deepEqual(runs(state, "x/a/p"), [])
})

test("a failing decision for the caller on the changed input denies, never to be retried", async () => {
  const state = setup({ "x/a/p": changing })
  state.decide = ({ caller, input }) => {
    if (caller === undefined && titled(input) === "secret") {
      throw new Error("no access service")
    }
    return "allowed"
  }
  const error = await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* refresh(actions, app(), plugin("a", "wrap"))
      return yield* Effect.flip(actions.run(request()))
    }),
  )
  assert.equal(error.code, "denied")
  assert.equal(error.retry, "never")
  assert.deepEqual(runs(state, "acme/app/h"), [])
})

test("an observer is asked as a participant, with the input of the operation or with the event", async () => {
  const state = setup({ "x/o/p": () => Effect.void })
  const asked: AccessRequest[] = []
  state.decide = (decision) => {
    asked.push(decision)
    return "allowed"
  }
  await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* refresh(actions, app(), plugin("o", "observe"))
      yield* actions.run(request())
      yield* settle(state)
    }),
  )
  const observer = asked.filter(({ caller }) => caller?.contribution === "x/o/p")
  assert.deepEqual(observer.map(({ target, takesPart, input: seen }) => ({ target, takesPart, seen })), [
    { target: op, takesPart: true, seen: input },
  ])
})
