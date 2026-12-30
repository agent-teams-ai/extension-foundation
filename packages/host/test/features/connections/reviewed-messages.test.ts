import assert from "node:assert/strict"
import test from "node:test"
import { parseMessage } from "../../../src/features/connections/domain/messages.ts"

const ask = (command: string, args: object) => JSON.stringify({ kind: "ask", id: 1, command, args })
test("reviewed page messages carry a reference and closed choice, never actor or editable facts", () => {
  for (const [command, args] of [["preview", { source: "file:plugin.tgz" }], ["install", { preview: "opaque", choice: "fresh" }],
    ["inspectChoice", { target: "a/plugin/point", contribution: "b/plugin/choice" }], ["chooseReviewed", { preview: "opaque", choice: "use" }],
    ["operation", { plugin: "a/plugin", operation: "original" }], ["history", { filter: {}, limit: 10 }]] as const) {
    assert.notEqual(parseMessage(ask(command, args)), undefined)
  }
  for (const args of [{ source: "file:plugin.tgz", choice: "fresh" }, { preview: "opaque" },
    { preview: "opaque", choice: "other" }, { preview: "opaque", choice: "fresh", digest: "forged" },
    { preview: "opaque", choice: "fresh", by: { kind: "person", id: "admin" } }]) {
    assert.equal(parseMessage(ask("install", args)), undefined)
  }
  assert.equal(parseMessage(ask("chooseReviewed", { preview: "opaque", choice: "use", target: "forged" })), undefined)
  assert.equal(parseMessage(ask("inspectChoice", { target: "a/plugin/point", by: "forged" })), undefined)
  for (const limit of [0, 1001, 1.5]) assert.equal(parseMessage(ask("history", { filter: {}, limit })), undefined)
  assert.equal(parseMessage(ask("history", { filter: { area: "other" }, limit: 10 })), undefined)
})
