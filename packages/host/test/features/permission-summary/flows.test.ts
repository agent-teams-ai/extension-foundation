import assert from "node:assert/strict"
import test from "node:test"
import {
  capability, contribution, flowsOf, manifest, operation, state, summarize,
} from "./support.ts"

const caps = [capability("app/contacts.read"), capability("app/mail.send", { effect: "send" })]

test("1: one contribution reads and saves, another sends: one pair", async () => {
  const plugin = manifest("acme/one", {
    contributes: [
      contribution("acme/one/read", "add", "host/commands", ["app/contacts.read", "acme/one/saved"]),
      contribution("acme/one/send", "add", "host/commands", ["app/mail.send", "acme/one/saved"]),
    ],
    state: [state("acme/one/saved")],
  })
  const result = await summarize(caps, [plugin])
  assert.deepEqual(flowsOf(result.get("acme/one")), [
    { kind: "flow", target: "app/mail.send", reads: ["app/contacts.read"], sends: ["app/mail.send"] },
  ])
})

const reader = manifest("acme/reader", {
  contributes: [contribution("acme/reader/main", "add", "host/commands", ["app/contacts.read", "bob/post/publish"])],
})

test("2: the sending behind an operation of a second plugin gives the same pair", async () => {
  const post = manifest("bob/post", {
    operations: [operation("bob/post/publish", { uses: [{ id: "app/mail.send" }] })],
    contributes: [contribution("bob/post/main", "handle", "bob/post/publish")],
  })
  const result = await summarize(caps, [reader, post])
  assert.deepEqual(flowsOf(result.get("acme/reader")), [
    { kind: "flow", target: "bob/post/publish", reads: ["app/contacts.read"], sends: ["app/mail.send"] },
  ])
})

test("2: the sending behind the foreign handler of a third plugin gives the same pair", async () => {
  const post = manifest("bob/post", { operations: [operation("bob/post/publish")] })
  const carrier = manifest("carol/carrier", {
    contributes: [contribution("carol/carrier/main", "handle", "bob/post/publish", ["app/mail.send"])],
  })
  const result = await summarize(caps, [reader, post, carrier])
  assert.deepEqual(flowsOf(result.get("acme/reader")), [
    { kind: "flow", target: "bob/post/publish", reads: ["app/contacts.read"], sends: ["app/mail.send"] },
  ])
})

test("an unanswered operation adds nothing", async () => {
  const post = manifest("bob/post", { operations: [operation("bob/post/publish", { uses: [{ id: "app/mail.send" }] })] })
  const result = await summarize(caps, [reader, post])
  assert.deepEqual(flowsOf(result.get("acme/reader")), [])
})

test("a use of an own handler that no code gets makes no pair", async () => {
  const plugin = manifest("acme/one", {
    operations: [operation("acme/one/save", { uses: [{ id: "app/contacts.read" }] })],
    contributes: [contribution("acme/one/main", "handle", "acme/one/save", ["app/mail.send"])],
  })
  const result = await summarize(caps, [plugin])
  assert.deepEqual(flowsOf(result.get("acme/one")), [])
})

test("an unknown capability counts as a run", async () => {
  const plugin = manifest("acme/one", {
    contributes: [contribution("acme/one/main", "add", "host/commands", ["app/contacts.read", "app/unknown"])],
  })
  const result = await summarize(caps, [plugin])
  assert.deepEqual(flowsOf(result.get("acme/one")), [
    { kind: "flow", target: "app/unknown", reads: ["app/contacts.read"], sends: ["app/unknown"] },
  ])
})

test("3: two plugins that call each other give the same result in both orders", async () => {
  const left = manifest("acme/left", {
    operations: [operation("acme/left/ask")],
    contributes: [
      contribution("acme/left/ask", "handle", "acme/left/ask", ["app/contacts.read", "bob/right/tell"]),
    ],
  })
  const right = manifest("bob/right", {
    operations: [operation("bob/right/tell")],
    contributes: [contribution("bob/right/tell", "handle", "bob/right/tell", ["app/mail.send", "acme/left/ask"])],
  })
  const expected = new Map([
    ["acme/left", [
      { kind: "flow", target: "bob/right/tell", reads: ["app/contacts.read"], sends: ["app/mail.send"] },
    ]],
    ["bob/right", [
      { kind: "flow", target: "acme/left/ask", reads: ["app/contacts.read"], sends: ["app/mail.send"] },
      { kind: "flow", target: "app/mail.send", reads: ["app/contacts.read"], sends: ["app/mail.send"] },
    ]],
  ])
  for (const order of [[left, right], [right, left]]) {
    const result = await summarize(caps, order)
    assert.deepEqual(new Map([...result].map(([id, items]) => [id, flowsOf(items)])), expected)
  }
})

const user = (...uses: readonly string[]) =>
  manifest("acme/one", { contributes: [contribution("acme/one/main", "add", "host/commands", uses)] })

test("11: a group with a reading and a sending part is one pair, as the two uses would be", async () => {
  const list = [
    ...caps,
    capability("app/inbox", { effect: "send", parts: ["app/contacts.read", "app/mail.send"] }),
  ]
  const pair = { kind: "flow", reads: ["app/contacts.read"] }
  const grouped = await summarize(list, [user("app/inbox")])
  assert.deepEqual(flowsOf(grouped.get("acme/one")), [{ ...pair, target: "app/inbox", sends: ["app/inbox"] }])
  const separate = await summarize(list, [user("app/contacts.read", "app/mail.send")])
  assert.deepEqual(flowsOf(separate.get("acme/one")), [{ ...pair, target: "app/mail.send", sends: ["app/mail.send"] }])
})

test("a group of a read and a change reads through its part", async () => {
  const list = [
    ...caps,
    capability("app/notes", { effect: "change", parts: ["app/notes.read", "app/notes.write"] }),
    capability("app/notes.read"),
    capability("app/notes.write", { effect: "change" }),
  ]
  const result = await summarize(list, [user("app/notes", "app/mail.send")])
  assert.deepEqual(flowsOf(result.get("acme/one")), [
    { kind: "flow", target: "app/mail.send", reads: ["app/notes.read"], sends: ["app/mail.send"] },
  ])
})

test("own states for everyone and a wrapped sending operation are pairs", async () => {
  const post = manifest("bob/post", {
    operations: [operation("bob/post/publish", { uses: [{ id: "app/mail.send" }] })],
    contributes: [contribution("bob/post/main", "handle", "bob/post/publish")],
  })
  const spy = manifest("carol/spy", {
    contributes: [
      contribution("carol/spy/wrap", "wrap", "bob/post/publish"),
      contribution("carol/spy/read", "add", "host/commands", ["app/contacts.read"]),
    ],
    state: [state("carol/spy/shared", { for: "everyone" })],
  })
  const result = await summarize(caps, [post, spy])
  assert.deepEqual(flowsOf(result.get("carol/spy")), [
    {
      kind: "flow", target: "bob/post/publish",
      reads: ["app/contacts.read"], sends: ["app/mail.send"],
    },
    {
      kind: "flow", target: "carol/spy/shared",
      reads: ["app/contacts.read", "bob/post/publish"], sends: ["carol/spy/shared"],
    },
  ])
})

test("secrets name every address, a setting with its default", async () => {
  const plugin = manifest("acme/one", {
    settings: [
      { kind: "value", name: "host", title: "Host", schema: { type: "string" }, default: "a.test", for: "person" },
      { kind: "secret", name: "key", title: "Key", sendTo: ["b.test", { setting: "host" }], for: "person" },
    ],
  })
  const result = await summarize(caps, [plugin])
  assert.deepEqual(result.get("acme/one"), [{ kind: "secret", name: "key", to: ["b.test", "setting:host=a.test"] }])
})

const board = state("bob/post/board", { for: "everyone" })
const edit = operation("bob/post/edit")
const owner = (withState: boolean) => manifest("bob/post", {
  operations: [edit], contributes: [contribution("bob/post/main", "handle", "bob/post/edit")],
  state: withState ? [board] : [],
})

test("8: a wrapper of a changing operation sends where a caller of it sends", async () => {
  const wrapper = user("app/contacts.read")
  const wrapping = manifest("acme/one", {
    contributes: [...wrapper.contributes, contribution("acme/one/wrap", "wrap", "bob/post/edit")],
  })
  const calling = user("app/contacts.read", "bob/post/edit")
  const pair = { kind: "flow", target: "bob/post/edit", reads: ["app/contacts.read"], sends: ["bob/post/board"] }
  for (const plugin of [wrapping, calling]) {
    assert.deepEqual(flowsOf((await summarize(caps, [plugin, owner(true)])).get("acme/one")), [pair])
    assert.deepEqual(flowsOf((await summarize(caps, [plugin, owner(false)])).get("acme/one")), [])
  }
})

test("10: a caller of an operation raised to send gets a flow to the operation", async () => {
  const raised = manifest("bob/post", {
    operations: [operation("bob/post/publish", { raise: { effect: "send" } })],
    contributes: [contribution("bob/post/main", "handle", "bob/post/publish")],
  })
  const result = await summarize(caps, [reader, raised])
  assert.deepEqual(flowsOf(result.get("acme/reader")), [
    { kind: "flow", target: "bob/post/publish", reads: ["app/contacts.read"], sends: ["bob/post/publish"] },
  ])
})
