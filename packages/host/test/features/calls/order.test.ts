import assert from "node:assert/strict"
import test from "node:test"
import { CallError } from "@extension-foundation/core"
import { Effect } from "effect"
import { capability, neighbours, operation, request, withCalls } from "./support.ts"
import type { Script } from "./support.ts"
import type { AccessRequest } from "../../../src/features/access/index.ts"

const refuse = async (script: Script, value: AccessRequest) => {
  const fakes = neighbours(script)
  const failure = await withCalls(fakes, (calls) => Effect.flip(calls.call(value)))
  assert.deepEqual(fakes.seen.started, [], "refused admission must not start history")
  const { code, retry, detail } = failure
  const { described, decided, ran, answered } = fakes.seen
  return { code, retry, detail, later: [described, decided.length, ran.length + answered.length] }
}

test("every step refuses before any later step is called", async () => {
  const cases: ReadonlyArray<readonly [string, Script, AccessRequest, object]> = [
    ["not JSON", {}, request(operation, { input: { text: Number.NaN } }),
      { code: "failed", retry: "never", detail: { reason: "not-json" }, later: [0, 0, 0] }],
    ["too large", {}, request(operation, { input: { text: "é".repeat(524_288) } }),
      { code: "failed", retry: "never", detail: { reason: "too-large" }, later: [0, 0, 0] }],
    ["depth", {}, request(operation, { depth: 17 }),
      { code: "cascade-limit", retry: "never", detail: undefined, later: [0, 0, 0] }],
    ["unknown target", {}, request("acme/notes/missing"),
      { code: "unavailable", retry: "never", detail: undefined, later: [1, 0, 0] }],
    ["schema", {}, request(operation, { input: { text: 5 } }),
      { code: "failed", retry: "never", detail: { reason: "invalid-input", paths: ["/text"] }, later: [1, 0, 0] }],
    ["denied", { decide: () => Effect.succeed("denied") }, request(),
      { code: "denied", retry: "never", detail: undefined, later: [1, 1, 0] }],
    ["access breaks", { decide: () => Effect.die(new Error("broken")) }, request(),
      { code: "denied", retry: "never", detail: undefined, later: [1, 1, 0] }],
    ["pre-auth deadline passed", { rootOpening: () => Effect.die("an expired capture must not open a root") }, request(operation, { deadline: 0 }),
      { code: "timeout", retry: "later", detail: undefined, later: [1, 0, 0] }],
  ]
  for (const [name, script, value, expected] of cases) {
    assert.deepEqual(await refuse(script, value), expected, name)
  }
})

test("the schema is checked before access is asked", async () => {
  const refusal = await refuse({ decide: () => Effect.succeed("denied") }, request(operation, { input: {} }))
  assert.deepEqual(refusal.later, [1, 0, 0])
  assert.equal(refusal.code, "failed")
})

test("an allowed call reaches the owner of the target with the same request", async () => {
  const fakes = neighbours()
  const answers = await withCalls(fakes, (calls) =>
    Effect.all([calls.call(request()), calls.call(request(capability))]))
  assert.deepEqual(answers, [1, 1])
  assert.deepEqual(fakes.seen.ran, [request()])
  assert.deepEqual(fakes.seen.decided, [request(), request(capability)])
  assert.deepEqual(fakes.seen.answered, [{ text: "a" }])
})

test("depth 16 is the last one allowed", async () => {
  assert.equal(await withCalls(neighbours(), (calls) => calls.call(request(operation, { depth: 16 }))), 1)
})

test("an answer that is not of the declared type is refused", async () => {
  const wrong: ReadonlyArray<readonly [Script, string]> = [
    [{ run: () => Effect.succeed("one") }, operation],
    [{ run: () => Effect.succeed(Number.POSITIVE_INFINITY) }, operation],
    [{ answer: () => Promise.resolve("one") }, capability],
  ]
  for (const [script, target] of wrong) {
    const failure = await withCalls(neighbours(script), (calls) => Effect.flip(calls.call(request(target))))
    assert.deepEqual([failure.code, failure.retry, failure.detail], ["failed", "never", { reason: "invalid-output" }])
  }
})

test("a capability that rejects is a failed call", async () => {
  const fakes = neighbours({ answer: () => Promise.reject(new Error("no projects")) })
  const failure = await withCalls(fakes, (calls) => Effect.flip(calls.call(request(capability))))
  assert.deepEqual([failure.code, failure.retry, failure.detail], ["failed", "never", undefined])
})

test("a capability's own refusal reaches the caller, another error does not", async () => {
  const refused = async (rejection: unknown) => {
    const fakes = neighbours({ answer: () => Promise.reject(rejection) })
    const { code, retry, detail } = await withCalls(fakes, (calls) => Effect.flip(calls.call(request(capability))))
    return { code, retry, detail }
  }
  assert.deepEqual(await refused(new CallError("limited", "later", { wait: 5 })),
    { code: "limited", retry: "later", detail: { wait: 5 } })
  assert.deepEqual(await refused(new CallError("quota", "later", { left: 0 })),
    { code: "failed", retry: "later", detail: { code: "quota", detail: { left: 0 } } })
  assert.deepEqual(await refused(new CallError("quota", "never")),
    { code: "failed", retry: "never", detail: { code: "quota" } })
  assert.deepEqual(await refused(new CallError("denied", "after-grant")),
    { code: "denied", retry: "never", detail: undefined })
  assert.deepEqual(await refused(new CallError("limited", "later", { wait: Number.NaN })),
    { code: "limited", retry: "later", detail: undefined })
  assert.deepEqual(await refused(new CallError("limited", "later", "x".repeat(1_048_576))),
    { code: "limited", retry: "later", detail: undefined })
  const secret = await refused(new Error("secret text"))
  assert.deepEqual(secret, { code: "failed", retry: "never", detail: undefined })
  assert.doesNotMatch(JSON.stringify(secret), /secret/)
})

test("the input is read once, so what was measured is what goes on", async () => {
  let reads = 0
  const changing = {
    get text() {
      reads += 1
      return reads === 1 ? "a" : "x".repeat(1_048_576)
    },
  }
  for (const input of [changing, new Proxy({ text: "a" }, {})]) {
    const fakes = neighbours()
    assert.equal(await withCalls(fakes, (calls) => calls.call(request(operation, { input }))), 1)
    assert.deepEqual(fakes.seen.ran[0]?.input, { text: "a" })
  }
})

test("an answer behind a Proxy is read as data", async () => {
  const fakes = neighbours({ output: { type: "object" }, run: () => Effect.succeed(new Proxy({ id: 1 }, {})) })
  assert.deepEqual(await withCalls(fakes, (calls) => calls.call(request())), { id: 1 })
})

test("a sender that changes its input while access decides changes nothing", async () => {
  const input = { text: "a" }
  const fakes = neighbours({
    decide: () => Effect.sync(() => {
      input.text = "changed"
      return "allowed" as const
    }),
  })
  await withCalls(fakes, (calls) => calls.call(request(operation, { input })))
  assert.deepEqual(fakes.seen.ran[0]?.input, { text: "a" })
})

test("the caller reaches access and the owner of the operation", async () => {
  const fakes = neighbours()
  const caller = { plugin: "acme/other", version: "1.0.0", contribution: "acme/other/c" }
  await withCalls(fakes, (calls) => calls.call({ ...request(), caller }))
  assert.deepEqual([fakes.seen.decided[0]?.caller, fakes.seen.ran[0]?.caller], [caller, caller])
})

test("a refused caller learns whether a grant would help", async () => {
  for (const retry of ["after-grant", "never"] as const) {
    const fakes = neighbours({ decide: () => Effect.succeed(retry === "never" ? "denied" : retry) })
    for (const target of [operation, capability]) {
      const failure = await withCalls(fakes, (calls) => Effect.flip(calls.call(request(target))))
      assert.deepEqual([failure.code, failure.retry], ["denied", retry])
    }
    assert.equal(fakes.seen.ran.length + fakes.seen.answered.length, 0)
  }
})

test("a capability is told the area, the caller and the limits of the decision", async () => {
  const fakes = neighbours({ limits: [{ max: 1 }] })
  const caller = { plugin: "acme/other", version: "1.0.0", contribution: "acme/other/c" }
  await withCalls(fakes, (calls) => calls.call({ ...request(capability), caller }))
  await withCalls(fakes, (calls) => calls.call(request(capability)))
  const told = fakes.seen.origins.map(({ area, caller, limits }) => ({ area, caller, limits }))
  assert.deepEqual(told, [
    { area: "team", caller, limits: [{ max: 1 }] },
    { area: "team", caller: undefined, limits: [{ max: 1 }] },
  ])
})
