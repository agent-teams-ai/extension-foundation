import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import type { PermissionItem } from "../../../src/features/permission-summary/index.ts"
import { capability, contribution, manifest, operation, summarize, withSummary } from "./support.ts"

const grown = (before: readonly PermissionItem[], after: readonly PermissionItem[]) =>
  withSummary([], (summary) => Effect.sync(() => summary.grown(before, after)))

type Of<K extends PermissionItem["kind"]> = Extract<PermissionItem, { readonly kind: K }>

const need: Of<"need"> = {
  kind: "need", contribution: "a/p/main", target: "app/x", effect: "change", importance: "ordinary",
  optional: false, on: { project: "id" }, only: ["a", "b"],
}
const flow: Of<"flow"> = { kind: "flow", target: "app/send", reads: ["r1", "r2"], sends: ["s1"] }
const secret: Of<"secret"> = { kind: "secret", name: "key", to: ["a.test", "b.test"] }
const opens: Of<"opens"> = { kind: "opens", operation: "a/p/op", effect: "change", importance: "ordinary", readOnly: true }
const background: Of<"background"> = { kind: "background", contribution: "a/p/job", everyMs: 3_600_000 }
const takesPart: Of<"takes-part"> = { kind: "takes-part", contribution: "a/p/w", action: "wrap", target: "b/q/op" }

interface Row {
  readonly name: string
  readonly before: PermissionItem
  readonly after: PermissionItem
}

const { on: _on, ...unbound } = need
const { only: _only, ...unlimited } = need

// `after` is not covered by `before`; the opposite direction is covered.
const widening: readonly Row[] = [
  { name: "optional became necessary", before: { ...need, optional: true }, after: need },
  { name: "on changed to every", before: need, after: { ...need, on: "every" } },
  { name: "on dropped to none", before: need, after: unbound },
  { name: "only wider", before: need, after: { ...need, only: ["a", "b", "c"] } },
  { name: "only removed", before: need, after: unlimited },
  { name: "higher effect", before: need, after: { ...need, effect: "send" } },
  { name: "higher importance", before: need, after: { ...need, importance: "important" } },
  { name: "new address", before: { ...secret, to: ["a.test"] }, after: secret },
  { name: "new read of a pair", before: { ...flow, reads: ["r1"] }, after: flow },
  { name: "new send of a pair", before: flow, after: { ...flow, sends: ["s1", "s2"] } },
  { name: "higher effect of an opened operation", before: opens, after: { ...opens, effect: "send" } },
  { name: "higher importance of an opened operation", before: opens, after: { ...opens, importance: "important" } },
  { name: "read only removed", before: opens, after: { ...opens, readOnly: false } },
  { name: "background more often", before: background, after: { ...background, everyMs: 60_000 } },
]

for (const { name, before, after } of widening) {
  test(`5: ${name} grows, its opposite does not`, async () => {
    assert.deepEqual(await grown([before], [after]), [after])
    assert.deepEqual(await grown([after], [before]), [])
  })
}

// Another identity: it grows, in both directions.
const other: readonly Row[] = [
  { name: "another contribution", before: need, after: { ...need, contribution: "a/p/renamed" } },
  { name: "another target", before: need, after: { ...need, target: "app/y" } },
  { name: "another binding", before: need, after: { ...need, on: { project: "other" } } },
  { name: "another secret", before: secret, after: { ...secret, name: "other" } },
  { name: "another part taken", before: takesPart, after: { ...takesPart, action: "check" } },
  { name: "another opened operation", before: opens, after: { ...opens, operation: "a/p/other" } },
  { name: "another background job", before: background, after: { ...background, contribution: "a/p/other" } },
]

for (const { name, before, after } of other) {
  test(`5: ${name} is a new item`, async () => {
    assert.deepEqual(await grown([before], [after]), [after])
  })
}

test("5: a new item of every kind grows from nothing, an equal one does not", async () => {
  const items = [need, secret, flow, takesPart, opens, background]
  assert.deepEqual(await grown([], items), items)
  assert.deepEqual(await grown(items, items), [])
})

test("5: the pairs of a flow may be covered by several old flows", async () => {
  const first: PermissionItem = { kind: "flow", target: "one", reads: ["r1"], sends: ["s1"] }
  const second: PermissionItem = { kind: "flow", target: "two", reads: ["r2"], sends: ["s1"] }
  assert.deepEqual(await grown([first, second], [flow]), [])
  assert.deepEqual(await grown([first], [flow]), [flow])
})

test("6: another chosen handler that sends to a new place grows the flow of the caller and the opened operation", async () => {
  const caps = [
    capability("app/contacts.read"), capability("app/mail.send", { effect: "send" }),
    capability("app/web.send", { effect: "send" }), capability("app/disk.write", { effect: "change" }),
  ]
  const caller = manifest("acme/reader", {
    contributes: [contribution("acme/reader/main", "add", "host/commands", ["app/contacts.read", "bob/post/publish"])],
  })
  const post = manifest("bob/post", { operations: [operation("bob/post/publish")] })
  const local = manifest("carol/local", {
    contributes: [contribution("carol/local/main", "handle", "bob/post/publish", ["app/disk.write"])],
  })
  const remote = manifest("dan/remote", {
    contributes: [contribution("dan/remote/main", "handle", "bob/post/publish", ["app/web.send"])],
  })
  const pick = (chosen: string) => summarize(caps, [caller, post, local, remote], {
    revision: 1, picked: { "bob/post/publish#handle": chosen }, order: {},
  })
  const before = await pick("carol/local/main")
  const after = await pick("dan/remote/main")
  const of = (result: ReadonlyMap<string, readonly PermissionItem[]>, id: string) => result.get(id) ?? []
  assert.deepEqual(await grown(of(before, "acme/reader"), of(after, "acme/reader")), [
    { kind: "flow", target: "bob/post/publish", reads: ["app/contacts.read"], sends: ["app/web.send"] },
    {
      kind: "need", contribution: "acme/reader/main", target: "bob/post/publish",
      effect: "send", importance: "important", optional: false,
    },
  ])
  assert.deepEqual(await grown(of(before, "bob/post"), of(after, "bob/post")), [
    { kind: "opens", operation: "bob/post/publish", effect: "send", importance: "important", readOnly: false },
  ])
})

test("an unreadable period breaks nothing and is always grown", async () => {
  const job = (name: string, every: string) =>
    ({ ...contribution("acme/one/" + name, "add", "host/schedule"), fields: { every } })
  const plugin = manifest("acme/one", { contributes: [job("bad", "soon"), job("endless", "1e999d"), job("minus", "-1h")] })
  const items = (await summarize([], [plugin])).get("acme/one") ?? []
  assert.deepEqual(items, ["bad", "endless", "minus"].map((name) =>
    ({ kind: "background", contribution: "acme/one/" + name, everyMs: 0 })))
  assert.deepEqual(await grown(items, items), items)
  const hourly = items.map((item) => ({ ...item, everyMs: 3_600_000 }))
  assert.deepEqual(await grown(items, hourly), hourly)
})

test("9: a wrapped operation that gets a handler which sends to a new place grows the flow of the wrapper", async () => {
  const caps = [capability("app/contacts.read"), capability("app/web.send", { effect: "send" })]
  const wrapper = manifest("acme/one", { contributes: [
    contribution("acme/one/read", "add", "host/commands", ["app/contacts.read"]),
    contribution("acme/one/wrap", "wrap", "bob/post/edit"),
  ] })
  const post = manifest("bob/post", { operations: [operation("bob/post/edit")] })
  const handled = (uses: readonly string[]) =>
    manifest("carol/handler", { contributes: [contribution("carol/handler/main", "handle", "bob/post/edit", uses)] })
  const flowsFor = async (uses: readonly string[]) =>
    (await summarize(caps, [wrapper, post, handled(uses)])).get("acme/one") ?? []
  assert.deepEqual(await grown(await flowsFor([]), await flowsFor(["app/web.send"])), [
    { kind: "flow", target: "bob/post/edit", reads: ["app/contacts.read"], sends: ["app/web.send"] },
  ])
})
