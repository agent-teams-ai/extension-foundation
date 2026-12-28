import assert from "node:assert/strict"
import test from "node:test"
import { HostError, oneOwner } from "../../src/index.ts"
import type { Subject } from "../../src/index.ts"
import { ann, code, remove, revisionOf, write } from "./host-support.ts"
import { bound, caller, fixture, info, installed, only, opened, p1, post, shape } from "./permission-support.ts"

const bob: Subject = { kind: "person", id: "bob" }
const robot: Subject = { kind: "service", id: "robot" }
const allowP1 = { contribution: caller, target: info.id, object: p1, lasts: "always" } as const

test("a call without a grant is refused and asked; the answer lets the next call through", async () => {
  const given = fixture()
  const { host, area } = await opened(given)
  const preview = await area.preview("mem:acme/a", ann)
  assert.deepEqual(preview.problems, [])
  assert.deepEqual(preview.permissions.filter((item) => item.kind === "need").map((item) => item.target), [info.id])
  await area.install(preview.preview, ann)
  const words = post(area, "p1", "private words")
  await assert.rejects(words, (error) => error instanceof HostError && error.retry === "after-grant")
  assert.equal(await code(words), "denied")
  assert.deepEqual(given.sent, [])
  const question = await only(area)
  assert.deepEqual([question.target, question.items.map((item) => item.object)], [info.id, [p1]])
  assert.deepEqual((await area.questions(bob)).items, [])
  assert.equal(await code(area.answer(question, "always", bob)), "not-allowed")
  assert.equal(await code(area.answer(question, "always", robot)), "not-allowed")
  await area.answer(question, "always", ann)
  assert.equal(await code(area.answer(question, "no", ann)), "gone")
  assert.equal(await code(post(area)), "done")
  assert.equal(given.sent.length, 1)
  // Questions keep a digest of the input, never the text.
  assert.equal(given.saved.some((value) => value.includes("private words")), false)
  const { grants } = await area.permissions("acme/a", ann)
  assert.deepEqual((await area.permissions("acme/a", bob)).grants, [])
  assert.equal(await code(area.revoke("acme/a", grants.map((grant) => grant.id), bob)), "not-allowed")
  await area.revoke("acme/a", grants.map((grant) => grant.id), ann)
  assert.equal(await code(post(area)), "denied")
  await host.close()
})

test("a malformed answer never changes the shown question, actor, grants or audit", async (t) => {
  const given = fixture()
  const owner = oneOwner(ann.id)
  const { host, area } = await opened({
    ...given,
    rights: {
      ...owner,
      may: async (subject, areaId, requests) => subject.id === bob.id
        ? requests.map(request => request.action !== "host/manage")
        : owner.may(subject, areaId, requests),
    },
  })
  t.after(async () => { await host.close() })
  await installed(area)
  const send = (by: Subject) => code(area.call(write, { projectId: "p1", text: "hello" }, by))
  assert.equal(await send(bob), "denied")
  const [question] = (await area.questions(bob)).items
  assert.ok(question !== undefined)
  const decisions = () => given.history.query({ area: "notes" }, 20)
  const before = await decisions()
  let accessorReads = 0
  const malformed: readonly Record<string, unknown>[] = [
    { everyone: true, by: ann }, { by: bob }, { everyone: "true" }, { everyone: false },
    { answer: "always" }, { id: "other" }, { revision: 1 }, { limit: null }, { unknown: true },
    { object: { ...p1, extra: "hidden" } }, { object: { type: p1.type, id: [1] } },
    { get object(): never { throw new Error("must not read an accessor") } },
    { get object() { accessorReads += 1; return p1 } },
    Object.defineProperty({}, "everyone", { value: true }),
    Object.fromEntries([[Symbol("hidden"), true]]),
    { object: null }, { object: undefined },
    { object: new class { readonly type = p1.type; readonly id = ["p1"] } },
    { object: { type: p1.type, id: new Array<string>(1) } },
    { object: { type: p1.type, id: Object.assign(["p1"], { extra: true }) } },
    { object: { type: p1.type, id: Object.defineProperty(["p1"], "0", {
      enumerable: true, get() { accessorReads += 1; return "p1" },
    }) } },
  ]
  for (const wider of malformed) {
    assert.equal(await code(area.answer(question, "always", bob, wider)), "bad-value")
  }
  assert.equal(accessorReads, 0)
  const unseen = { type: p1.type, id: ["p2"] }
  assert.equal(await code(area.answer(question, "always", bob, { object: unseen })), "invalid-value")
  assert.equal(await code(area.answer(question, "always", bob, { everyone: true })), "not-allowed")
  assert.deepEqual((await area.questions(bob)).items, [question])
  assert.deepEqual((await area.permissions("acme/a", ann)).grants, [])
  assert.deepEqual(await decisions(), before)
  assert.deepEqual(given.sent, [])
  const actor = { kind: "person" as const, id: bob.id }
  const selected = { type: p1.type, id: ["p1"] }
  const accepted = area.answer(question, "always", actor, { object: selected })
  actor.id = ann.id
  selected.id[0] = "p2"
  await accepted
  const { grants } = await area.permissions("acme/a", ann)
  assert.deepEqual(grants.map(grant => [grant.by, grant.for, grant.object]), [[bob, "person:bob", p1]])
  assert.equal(await send(bob), "done")
  assert.equal(await send(ann), "denied")
  assert.equal(given.sent.length, 1)
})

test("allow takes what the plugin asks for, and only that", async () => {
  const given = fixture()
  const { host, area } = await opened(given)
  await installed(area)
  assert.equal(await code(area.allow("acme/a", [{ ...allowP1, target: "app/other" }], ann)), "bad-value")
  assert.equal(await code(area.allow("acme/a", [{ ...allowP1, contribution: "acme/a/none" }], ann)), "bad-value")
  assert.equal(await code(area.allow("acme/a", [allowP1], robot)), "not-allowed")
  assert.equal(await code(area.allow("acme/a", [{ ...allowP1, everyone: true }], bob)), "not-allowed")
  await area.allow("acme/a", [allowP1], ann)
  assert.equal(await code(post(area)), "done")
  assert.equal(await code(post(area, "p2")), "denied")
  await area.objectRemoved(p1)
  assert.equal(await code(post(area)), "denied")
  await host.close()
})

test("managing the area and its history take `host/manage`", async () => {
  const given = fixture()
  const { host, area } = await opened(given)
  const preview = await area.preview("mem:acme/a", ann)
  assert.equal(await code(area.install(preview.preview, bob)), "not-allowed")
  await area.install(preview.preview, ann)
  const revision = await revisionOf(area, "acme/a")
  for (const refused of [
    () => area.disable("acme/a", revision, bob), () => area.enable("acme/a", revision, bob),
    () => remove(area, "acme/a", "keep", bob), () => area.choose(write, caller, bob),
    () => area.order(write, [caller], bob), () => area.history({}, 10, bob),
    () => area.saveSettings("acme/a", { label: "b" }, bob), () => area.trust("acme/a", true, bob, true),
  ]) {
    assert.equal(await code(refused()), "not-allowed")
  }
  assert.equal(await code(area.saveSettings("acme/a", { label: "b" }, robot)), "not-allowed")
  await area.saveSettings("acme/a", { label: "b" }, ann)
  assert.deepEqual(await area.settings("acme/a", ann), { label: "b" })
  await area.trust("acme/a", true, ann)
  assert.deepEqual((await area.permissions("acme/a", ann)).trusted, ["person:ann"])
  assert.deepEqual((await area.permissions("acme/a", bob)).trusted, [])
  // Trust covers ordinary permissions only; this capability is important.
  assert.equal(await code(post(area)), "denied")
  await area.allow("acme/a", [allowP1], ann)
  assert.equal(await code(post(area)), "done")
  assert.equal(await code(area.history({}, 0, ann)), "bad-value")
  const activities = await area.history({ plugin: "acme/a" }, 10, ann)
  assert.equal(activities.activities.length > 0, true)
  await host.close()
})

test("a decision that cannot be written stops the command, except taking a permission away", async () => {
  const given = fixture()
  const { host, area } = await opened(given)
  const preview = await area.preview("mem:acme/a", ann)
  given.down.history = true
  assert.equal(await code(area.install(preview.preview, ann)), "storage-failed")
  assert.deepEqual(await area.list(), [])
  given.down.history = false
  await area.install(preview.preview, ann)
  await area.allow("acme/a", [allowP1], ann)
  const { grants } = await area.permissions("acme/a", ann)
  given.down.history = true
  assert.equal(await code(area.allow("acme/a", [{ ...allowP1, object: "every" }], ann)), "storage-failed")
  assert.equal((await area.permissions("acme/a", ann)).grants.length, 1)
  await area.revoke("acme/a", grants.map((grant) => grant.id), ann)
  await area.disable("acme/a", await revisionOf(area, "acme/a"), ann)
  assert.deepEqual((await area.list()).map((view) => view.status), ["disabled"])
  await host.close()
})

test("a removed plugin leaves no grant and no question for the next one of its name", async () => {
  const given = fixture()
  const { host, area } = await opened(given)
  await installed(area)
  await area.allow("acme/a", [allowP1], ann)
  assert.equal(await code(post(area, "p2")), "denied")
  given.removed.length = 0
  await remove(area, "acme/a", "keep")
  // Questions go first: an answer in between must not leave a grant.
  assert.ok(given.removed.indexOf("questions") < given.removed.indexOf("grants"), given.removed.join(" "))
  assert.deepEqual((await area.questions(ann)).items, [])
  await installed(area, "reuse")
  assert.deepEqual((await area.permissions("acme/a", ann)).grants, [])
  assert.equal(await code(post(area)), "denied")
  await host.close()
})

test("a need that names no object is refused at installation", async () => {
  const given = fixture(shape([{ id: info.id }]))
  const { host, area } = await opened(given)
  const preview = await area.preview("mem:acme/a", ann)
  assert.deepEqual(preview.problems.map((problem) => problem.code), ["need-without-object"])
  assert.equal(await code(area.install(preview.preview, ann)), "need-problems")
  assert.deepEqual(await area.list(), [])
  await host.close()
})
