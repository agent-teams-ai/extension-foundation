import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { FRAME_LIMIT, parseMessage } from "../../../src/features/connections/domain/messages.ts"
import { harness, idlePage } from "./session-support.ts"

test("closed messages reject actor injection, invalid IDs, malformed JSON and non-JSON numbers", () => {
  for (const text of ["{", "x".repeat(FRAME_LIMIT + 1), '{"kind":"stop","id":0}', '{"kind":"stop","id":1.5}', '{"kind":"stop","id":9007199254740992}', '{"kind":"hello","format":1,"by":{}}', '{"kind":"ask","id":1,"command":"call","args":{}}', '{"kind":"ask","id":1,"command":"enable","args":{"plugin":"a/b","revision":1,"by":{"id":"other"}}}', '{"kind":"ask","id":1,"command":"callFrom","args":{"from":{"reference":"x"},"target":"a/b/c","input":1e400,"open":[]}}', '{"kind":"watch","id":1,"topic":{"part":"place","place":"\\ud800"}}']) {
    assert.equal(parseMessage(text), undefined, text.slice(0, 120))
  }
  assert.equal(parseMessage('{"kind":"stop","id":1}')?.kind, "stop")
})

test("bad admission closes synchronously with exactly one safe diagnostic; format has its own refusal", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    let effects = 0
    const page = { ...idlePage(), ask: () => Effect.sync(() => { effects += 1; return null }) }
    const first = yield* harness(page)
    first.receive({ kind: "ask", id: 1, command: "enable", args: { plugin: "a/b", revision: 1 } })
    first.receive({ kind: "hello", format: 1 })
    assert.deepEqual(first.sent, [{ kind: "refused", id: 0, code: "bad-message", retry: "never" }])
    assert.equal(effects, 0)
    const format = yield* harness(page)
    format.receive({ kind: "hello", format: 2 })
    format.receive({ kind: "hello", format: 1 })
    assert.deepEqual(format.sent, [{ kind: "refused-format", format: 1 }])
  })))
})

test("only fresh asks and watches allocate IDs; completed stops are harmless", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const client = yield* harness(idlePage())
    yield* client.hello
    client.receive({ kind: "ask", id: 1, command: "enable", args: { plugin: "a/b", revision: 1 } })
    assert.equal((yield* client.next).kind, "answer")
    client.receive({ kind: "stop", id: 1 })
    client.receive({ kind: "stop", id: 1 })
    client.receive({ kind: "ask", id: 2, command: "enable", args: { plugin: "a/b", revision: 1 } })
    assert.equal((yield* client.next).kind, "answer")
    client.receive({ kind: "watch", id: 2, topic: { part: "plugins" } })
    assert.deepEqual(yield* client.next, { kind: "refused", id: 0, code: "bad-message", retry: "never" })
  })))
})


test("page messages cannot opt into Host ordinary draft field policy", () => {
  assert.equal(parseMessage(JSON.stringify({ kind: "watch", id: 1, topic: {
    part: "state", from: { reference: "view" }, state: "hana/desk/draft",
    ordinaryDraftFields: [{ plugin: "hana/desk", state: "hana/desk/draft", field: "/text" }],
  } })), undefined)
})
