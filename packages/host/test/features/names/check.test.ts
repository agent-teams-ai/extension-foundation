import assert from "node:assert/strict"
import test from "node:test"
import type { Manifest, ManifestSetting, NeedUse } from "@extension-foundation/core"
import { capability, contribution, found, manifest, namesOf, operation, schema } from "./support.ts"

const project = { type: "app/project", id: ["project"] }
const issues = capability("app/issues.create", { effect: "send", object: project })
const net = capability("app/net.get", {
  only: { schema: { type: "object", required: ["to"], properties: { to: { type: "array", items: { type: "string" } } } }, required: true },
})
const read = capability("app/notes.read")

const settings: readonly ManifestSetting[] = [
  { kind: "value", name: "home", title: "Home", schema: {}, default: "a.example", for: "person" },
  { kind: "value", name: "count", title: "Count", schema: {}, default: 1, for: "person" },
  { kind: "secret", name: "token", title: "Token", sendTo: [], for: "person" },
]
const answering = (uses: readonly NeedUse[], object: "none" | readonly string[] = "none"): Manifest => manifest("a/b", {
  settings,
  opens: { operations: [operation("a/b/open", { uses, object, input: schema("projectId") })] },
})
const viewing = (use: NeedUse): Manifest => manifest("a/b", { settings, contributes: [contribution("a/b/page", "a/b/tabs", [use])] })

const cases: readonly (readonly [string, Manifest, Manifest])[] = [
  ["need-without-object", answering([{ id: issues.id }]), answering([{ id: issues.id, on: "every" }])],
  ["bad-on", answering([{ id: issues.id, on: { wrong: "projectId" } }]), answering([{ id: issues.id, on: { project: "projectId" } }])],
  ["bad-on", answering([{ id: issues.id, on: { project: "missing" } }]), answering([{ id: issues.id, on: { project: { setting: "home" } } }])],
  ["bad-on", answering([{ id: issues.id, on: { project: { setting: "token" } } }]), answering([{ id: issues.id, on: "every" }])],
  ["bad-on", answering([{ id: read.id, on: { project: "projectId" } }]), answering([{ id: read.id, on: "every" }])],
  ["bad-on", answering([{ id: read.id, on: {} }]), answering([{ id: read.id }])],
  ["open-capability", viewing({ id: net.id }), viewing({ id: net.id, only: { to: ["a.example"] } })],
  ["bad-limit", viewing({ id: read.id, only: {} }), viewing({ id: read.id })],
  ["bad-limit", viewing({ id: net.id, only: { to: [{ setting: "count" }] } }), viewing({ id: net.id, only: { to: [{ setting: "home" }] } })],
  ["bad-limit", viewing({ id: net.id, only: { to: [{ setting: "token" }] } }), viewing({ id: net.id, only: { to: [] } })],
  ["bad-limit", viewing({ id: net.id, only: { to: [{ setting: "none" }] } }), viewing({ id: net.id, only: { to: [] } })],
]

test("each code is found in a hand-written manifest and not in its corrected twin", async () => {
  const names = await namesOf([issues, net, read])
  for (const [code, wrong, right] of cases) {
    const at = wrong.contributes.at(0)?.id ?? "a/b/open"
    const need = wrong.contributes.at(0)?.uses.at(0)?.id ?? wrong.opens.operations.at(0)?.uses.at(0)?.id
    assert.deepEqual(found(names.check("test", wrong, [])), [[code, at, need]], JSON.stringify(wrong))
    assert.deepEqual(found(names.check("test", right, [])), [], JSON.stringify(right))
  }
})

test("a read-only operation needs nothing above read, also through inner operations", async () => {
  const names = await namesOf([issues, read])
  const inner = (id: string, readOnly: boolean, uses: readonly NeedUse[] = []) =>
    operation(id, { uses, ...(readOnly ? { readOnly: true as const } : {}) })
  const outer = (uses: readonly NeedUse[]) => inner("a/b/outer", true, uses)
  const check = (...operations: ReturnType<typeof inner>[]) =>
    found(names.check("test", manifest("a/b", { opens: { operations } }), []))
  assert.deepEqual(check(outer([{ id: issues.id, on: "every" }])), [["read-only", "a/b/outer", issues.id]])
  assert.deepEqual(check(outer([{ id: read.id }])), [])
  assert.deepEqual(check(outer([{ id: "a/b/write" }]), inner("a/b/write", false)), [["read-only", "a/b/outer", "a/b/write"]])
  const deep = check(
    outer([{ id: "a/b/look" }]), inner("a/b/look", true, [{ id: "a/b/send" }]),
    inner("a/b/send", true, [{ id: issues.id, on: "every" }, { id: "a/b/look" }]),
  )
  assert.deepEqual(deep.map((problem) => problem.join(" ")).toSorted(), [
    "read-only a/b/look a/b/send", "read-only a/b/outer a/b/look", `read-only a/b/send ${issues.id}`,
  ])
})

test("a target that nobody offers is left to the preview", async () => {
  const names = await namesOf([])
  assert.deepEqual(found(names.check("test", viewing({ id: "app/gone.read", only: {}, on: { x: "y" } }), [])), [])
})

test("replacing or handling an operation of another plugin asks for the object; a view does not", async () => {
  const names = await namesOf([issues])
  const other = manifest("c/d", { opens: { operations: [operation("c/d/save", { input: schema("projectId") })] } })
  const by = (action: "replace" | "handle" | "observe", use: NeedUse) =>
    found(names.check("test", manifest("a/b", { contributes: [contribution("a/b/main", "c/d/save", [use], action)] }), [other]))
  for (const action of ["replace", "handle"] as const) {
    assert.deepEqual(by(action, { id: issues.id }), [["need-without-object", "a/b/main", issues.id]])
    assert.deepEqual(by(action, { id: issues.id, on: { project: "projectId" } }), [])
  }
  assert.deepEqual(by("observe", { id: issues.id }), [])
})

test("what answers a read-only operation, of this plugin or an active one, stays at read", async () => {
  const names = await namesOf([issues, read])
  const send = { id: issues.id, on: "every" as const }
  const look = operation("c/d/look", { readOnly: true })
  const check = (parts: Parameters<typeof manifest>[1], active: readonly Manifest[] = [manifest("c/d", { opens: { operations: [look] } })]) =>
    found(names.check("test", manifest("a/b", parts), active))
  for (const action of ["handle", "replace"] as const) {
    const answering = (use: NeedUse) => ({ contributes: [contribution("a/b/main", look.id, [use], action)] })
    assert.deepEqual(check(answering({ ...send, optional: true })), [["read-only", "a/b/main", issues.id]])
    assert.deepEqual(check(answering({ id: "host/notify" })), [["read-only", "a/b/main", "host/notify"]])
    assert.deepEqual(check(answering({ id: read.id })), [])
  }
  // A foreign handler gets its own `uses`, also when the operation declares some.
  const fixed = manifest("c/d", { opens: { operations: [operation("c/d/look", { readOnly: true, uses: [{ id: read.id }] })] } })
  assert.deepEqual(check({ contributes: [contribution("a/b/main", look.id, [send], "handle")] }, [fixed]), [["read-only", "a/b/main", issues.id]])
  // The handler of an own operation that declares `uses` gets those.
  const own = operation("a/b/look", { readOnly: true, uses: [{ id: read.id }] })
  assert.deepEqual(check({ opens: { operations: [own] }, contributes: [contribution("a/b/main", own.id, [send], "handle")] }), [])
  // A `replace` of a known operation is its replacement, with a view or without.
  const view = { web: "w.js", styles: "shared" as const, html: false }
  const withView = { contributes: [{ ...contribution("a/b/main", look.id, [send], "replace"), views: [view] }] }
  assert.deepEqual(check(withView), [["read-only", "a/b/main", issues.id]])
  // An inner read-only operation counts with what its known handler needs.
  const sending = manifest("c/d", {
    opens: { operations: [look] }, contributes: [contribution("c/d/main", look.id, [send], "handle")],
  })
  const outer = { opens: { operations: [operation("a/b/outer", { readOnly: true, uses: [{ id: look.id }] })] } }
  assert.deepEqual(check(outer, [sending]), [["read-only", "a/b/outer", look.id]])
  assert.deepEqual(check(outer), [])
})

test("a read-only operation raises nothing, and an unlisted notification is not harmless", async () => {
  const names = await namesOf([])
  const check = (extra: Parameters<typeof operation>[1]) =>
    found(names.check("test", manifest("a/b", { opens: { operations: [operation("a/b/look", { readOnly: true, ...extra })] } }), []))
  assert.deepEqual(check({ raise: { effect: "change" } }), [["read-only", "a/b/look", "a/b/look"]])
  assert.deepEqual(check({ raise: { importance: "important" } }), [])
  assert.deepEqual(check({ uses: [{ id: "host/notify" }] }), [["read-only", "a/b/look", "host/notify"]])
  assert.deepEqual(check({ uses: [{ id: "app/unknown.send" }] }), [])
})

test("a replace of an operation nobody offers yet asks for the object; one with a view does not", async () => {
  const names = await namesOf([issues])
  const replacing = { ...contribution("a/b/main", "c/d/save", [{ id: issues.id }], "replace") }
  const of = (entry: typeof replacing) => found(names.check("test", manifest("a/b", { contributes: [entry] }), []))
  assert.deepEqual(of(replacing), [["need-without-object", "a/b/main", issues.id]])
  // Nobody offers the target: a view says that it is an item.
  assert.deepEqual(of({ ...replacing, views: [{ web: "w.js", styles: "shared", html: false }] }), [])
})

test("a foreign handler and a replacement with a view are judged in either order of the plugins", async () => {
  const names = await namesOf([issues, read])
  const owner = manifest("c/d", {
    opens: { operations: [operation("c/d/look", { readOnly: true, uses: [{ id: read.id }], input: schema("projectId") })] },
  })
  const view = { web: "w.js", styles: "shared" as const, html: false }
  const cases = [
    [contribution("a/b/main", "c/d/look", [{ id: issues.id, on: "every" }], "handle"), [["read-only", "a/b/main", issues.id]]],
    [{ ...contribution("a/b/main", "c/d/look", [{ id: issues.id }], "replace"), views: [view] },
      [["need-without-object", "a/b/main", issues.id], ["read-only", "a/b/main", issues.id]]],
  ] as const
  for (const [entry, expected] of cases) {
    const sender = manifest("a/b", { contributes: [entry] })
    for (const active of [[owner, sender], [sender, owner]]) {
      assert.deepEqual(found(names.check("test", sender, active)), expected)
    }
  }
})

test("the uses that a handler of an own operation never gets name no object", async () => {
  const names = await namesOf([issues, read])
  const own = operation("a/b/open", { uses: [{ id: read.id }], input: schema("projectId") })
  const main = contribution("a/b/main", own.id, [{ id: issues.id }, { id: issues.id, on: { wrong: "x" } }], "handle")
  assert.deepEqual(found(names.check("test", manifest("a/b", { opens: { operations: [own] }, contributes: [main] }), [])), [])
})


test("only an unmapped add view on a declared place may bind its input", async () => {
  const names = await namesOf([issues])
  const place = { id: "c/d/tabs", exportName: "tabs", kind: "tab", input: schema("projectId") }
  const owner = manifest("c/d", { opens: { places: [place] } })
  const use = { id: issues.id, on: { project: "projectId" } }
  const view = { web: "w.js", styles: "shared" as const, html: false }
  const add = { ...contribution("a/b/page", place.id, [use]), views: [view] }
  const check = (entry: typeof add) => found(names.check("test", manifest("a/b", { contributes: [entry] }), [owner]))
  assert.deepEqual(check(add), [])
  assert.deepEqual(check({ ...add, input: { subject: "projectId" } }), [["bad-on", add.id, issues.id]])
  assert.deepEqual(check({ ...add, views: [] }), [["bad-on", add.id, issues.id]])
  assert.deepEqual(check({ ...add, action: "change" }), [["bad-on", add.id, issues.id]])
  assert.deepEqual(check({ ...add, target: "c/d/missing" }), [["bad-on", add.id, issues.id]])
  assert.deepEqual(check({ ...add, uses: [{ id: issues.id, on: { project: "absent" } }] }), [["bad-on", add.id, issues.id]])
})
