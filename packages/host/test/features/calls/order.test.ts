import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { capability, neighbours, operation, request, withCalls } from "./support.ts"
import type { Script } from "./support.ts"
import type { AccessRequest } from "../../../src/features/access/contracts/access.ts"

const refuse = async (script: Script, value: AccessRequest) => {
  const fakes = neighbours(script)
  const failure = await withCalls(fakes, (calls) => Effect.flip(calls.call(value)))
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
    ["deadline passed", {}, request(operation, { deadline: 0 }),
      { code: "timeout", retry: "later", detail: undefined, later: [1, 1, 0] }],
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
