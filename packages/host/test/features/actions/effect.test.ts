import assert from "node:assert/strict"
import test from "node:test"
import type { EffectKind, ManifestOperation, NeedUse } from "@extension-foundation/core"
import { Effect } from "effect"
import { effectOf, effectOfUses } from "../../../src/features/actions/domain/effect-rank.ts"
import type { Participant, PlannedOperation } from "../../../src/features/actions/domain/participants.ts"
import { fail } from "./behaviors.ts"
import { contribution, operation } from "./manifests.ts"
import { app, plugin, refresh, request, runs, setup } from "./scene.ts"
import { withActions } from "./support.ts"

const uses = (...ids: readonly string[]): readonly NeedUse[] => ids.map((id) => ({ id }))
const who = (...ids: readonly string[]): Participant => ({
  ...contribution("x/p/c", "handle", "acme/app/op", { uses: uses(...ids) }),
  plugin: "x/p",
  version: "1.0.0",
})

const planned = (
  declared: Partial<ManifestOperation> = {},
  extra: Partial<PlannedOperation> = {},
): PlannedOperation => ({ declared: operation("acme/app/op", declared), checks: [], wraps: [], collects: [], ...extra })

const capabilities: Record<string, EffectKind> = { "a/read": "read", "a/send": "send" }

const rows: readonly (readonly [string, PlannedOperation, EffectKind])[] = [
  ["the floor", planned(), "change"],
  ["the floor of a read-only one", planned({ readOnly: true }), "read"],
  ["its own capability", planned({ uses: uses("a/send") }), "send"],
  ["an unknown capability", planned({ uses: uses("a/other") }), "run"],
  ["settings are no capability", planned({ uses: uses("host/settings") }), "change"],
  ["the handler", planned({}, { handler: who("a/send") }), "send"],
  ["the replacement", planned({}, { replacement: who("a/send") }), "send"],
  ["a raised effect", planned({ raise: { effect: "run" } }), "run"],
  ["a missing inner operation", planned({ uses: uses("acme/app/none") }), "change"],
  ["an inner operation", planned({ uses: uses("acme/app/inner") }), "send"],
  ["a cycle", planned({ uses: uses("acme/app/op") }), "change"],
]

for (const [name, value, expected] of rows) {
  test(`effect: ${name}`, () => {
    const operations = new Map([
      ["acme/app/op", value],
      ["acme/app/inner", planned({ uses: uses("a/send", "acme/app/op") })],
    ])
    assert.equal(effectOf("acme/app/op", { operations, capability: (id) => capabilities[id] }), expected)
  })
}

test("an operation that sends is strict: a broken wrapper stops it", async () => {
  const state = setup({ "x/w/p": () => fail() })
  state.capabilities.push({ id: "acme/mail.send", effect: "send", input: {}, output: {}, contract: "sha256:0" })
  const error = await withActions(state, (actions) =>
    Effect.gen(function* () {
      yield* refresh(actions, app({ uses: uses("acme/mail.send") }), plugin("w", "wrap"))
      return yield* Effect.flip(actions.run(request()))
    }),
  )
  assert.deepEqual(error.detail, { reason: "wrapper-failed" })
  assert.deepEqual(runs(state, "acme/app/h"), [])
})


test("a collection cannot invoke a read operation with independent effectful reactors", () => {
  const nested = planned({ readOnly: true })
  const observer = { ...who(), action: "observe" as const, target: "acme/app/op" }
  const sources = { operations: new Map([["acme/app/op", nested]]), observers: new Map([["acme/app/op", [observer]]]),
    capability: (id: string) => capabilities[id] }
  assert.equal(effectOfUses(uses("acme/app/op"), sources), "run")
})
