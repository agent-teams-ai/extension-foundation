import assert from "node:assert/strict"
import test from "node:test"
import { combineCapabilities } from "../../../src/features/capabilities/application/use-cases/combine.ts"
import type { CapabilityInfo } from "../../../src/features/access/contracts/capabilities.ts"
import { httpInfo, info, notifyInfo, origin, owner } from "./support.ts"

const combine = (application: readonly CapabilityInfo[]) =>
  combineCapabilities(owner("application", application), owner("network", [httpInfo]), notifyInfo)

const object = { type: "a/thing", id: ["id"] }
const only = { schema: {}, required: true }

test("10: one list, and run goes to the owner of the id", async () => {
  const combined = combine([info("a/x.read"), notifyInfo])
  assert.deepEqual(combined.list().map(({ id }) => id), ["a/x.read", "host/notify", "host/http.request"])
  assert.deepEqual(await combined.run("a/x.read", {}, origin), ["application", "a/x.read"])
  assert.deepEqual(await combined.run("host/notify", {}, origin), ["application", "host/notify"])
  assert.deepEqual(await combined.run("host/http.request", {}, origin), ["network", "host/http.request"])
  await assert.rejects(combined.run("a/unknown.read", {}, origin), { code: "unavailable", retry: "never" })
  assert.ok(Object.isFrozen(combined.list()))
})

test("10: an application entry of the platform, a repeated id and a harmless looking notify are refused", () => {
  for (const [list, named] of [
    [[info("host/http.request")], "host/http.request"],
    [[info("host/other.read")], "host/other.read"],
    [[info("a/x.read"), info("a/x.read")], "a/x.read"],
    [[notifyInfo, notifyInfo], "host/notify"],
    [[info("host/notify", { contract: notifyInfo.contract.replace("sha256:", "sha256:0") })], "host/notify"],
  ] as const) {
    assert.throws(() => combine(list), (error) => error instanceof TypeError && error.message.includes(named), named)
  }
})

test("10: the effect of host/notify is the one of its definition, and it is never ordinary", () => {
  const listed = combine([{ ...notifyInfo, effect: "read" }]).list().find(({ id }) => id === "host/notify")
  assert.equal(listed?.effect, "send")
  assert.throws(() => combine([{ ...notifyInfo, importance: "ordinary" }]), TypeError)
  assert.throws(
    () => combine([{ ...notifyInfo, effect: "read" }, info("a/x.group", { parts: ["host/notify"], importance: "important" })]),
    TypeError,
  )
})

test("10: a consistent group is accepted, also with a part of the platform", () => {
  const list = [
    info("a/x.all", { effect: "send", parts: ["a/x.read", "a/x.write", "host/http.request"], object, only }),
    info("a/x.read", { importance: "ordinary", object }),
    info("a/x.write", { effect: "change", importance: "ordinary" }),
  ]
  assert.equal(combine(list).list().length, 4)
  assert.equal(combine([info("a/x.all", { importance: "ordinary", parts: ["a/x.read"] }), info("a/x.read", { importance: "ordinary" })]).list().length, 3)
})

test("10: one wrong group for each condition names the group and the part", () => {
  const wrong: readonly (readonly [string, Partial<CapabilityInfo>, CapabilityInfo | undefined])[] = [
    ["a part that is not in the list", {}, undefined],
    ["a part that is a group", {}, info("a/x.part", { parts: [] })],
    ["a lower effect", { effect: "change" }, info("a/x.part", { effect: "send" })],
    ["a lower importance", { importance: "ordinary" }, info("a/x.part", { importance: "important" })],
    ["a lower importance than a silent part", { importance: "ordinary" }, info("a/x.part")],
    ["a part with an object", {}, info("a/x.part", { object })],
    ["a part with another object", { object: { type: "a/other", id: ["id"] } }, info("a/x.part", { object })],
    ["a part that requires a limit", {}, info("a/x.part", { only })],
    ["a group whose limit is optional", { only: { schema: {}, required: false } }, info("a/x.part", { only })],
  ]
  for (const [name, group, part] of wrong) {
    const list = [info("a/x.group", { ...group, parts: ["a/x.part"] }), ...(part === undefined ? [] : [part])]
    assert.throws(
      () => combine(list),
      (error) => error instanceof TypeError && error.message.includes("a/x.group") && error.message.includes("a/x.part"),
      name,
    )
  }
})
