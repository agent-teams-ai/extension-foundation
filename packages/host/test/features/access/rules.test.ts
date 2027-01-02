import { StorageFailed } from "../../../src/features/installations/contracts/errors.ts"
import assert from "node:assert/strict"
import test from "node:test"
import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import type { Access, AccessFacts, AccessRequest, Decision } from "../../../src/features/access/index.ts"
import type { Grant } from "../../../src/features/grants/index.ts"
import {
  capabilities, contribution, contributionOf, digest, facts, grant, limitSchema, list, neighbours, operation, outcome,
  project, read, request, send, team, uses, withAccess, write,
} from "./support.ts"
import type { Script } from "./support.ts"

const decisions = async (
  script: Script,
  given: AccessFacts,
  requests: readonly AccessRequest[],
  prepare: (access: Access) => Effect.Effect<void> = () => Effect.void,
) => {
  const fakes = neighbours(script)
  const answers = await withAccess(fakes, (access) => Effect.gen(function* () {
    yield* access.refresh("team", given)
    yield* prepare(access)
    const found: Decision[] = []
    for (const entry of requests) {
      found.push(yield* access.decide(entry))
    }
    return found
  }))
  return { answers: answers.map(outcome), decisions: answers, ...fakes }
}

const answering = (name: string, target: string, needs: Parameters<typeof contributionOf>[1]) =>
  contributionOf(name, needs, { action: "handle", target })

const user = facts({ contributions: [contributionOf(contribution, [uses(write), uses(read), uses(send), uses(list)])] })
const inTeam = () => [team("t")]

test("2: the nearest level decides, and on one level no wins", async () => {
  const at = (object: Grant["object"], answer: Grant["answer"]) => grant({ target: write, object, answer })
  const run = (grants: readonly Grant[]) => decisions({ grants, containers: inTeam }, user, [request(write)])
  assert.deepEqual((await run([at(team("t"), "yes"), at(project("p1"), "no")])).answers, ["never"])
  assert.deepEqual((await run([at(team("t"), "no"), at(project("p1"), "yes")])).answers, [true])
  assert.deepEqual((await run([at(project("p1"), "yes"), at(project("p1"), "no")])).answers, ["never"])
  assert.deepEqual((await run([at("every", "no"), at(team("t"), "yes")])).answers, [true])
})

const creating = "bob/tasks/create-task"
const handling = "bob/tasks/handle"
const bound = uses(write, { on: { projectId: "projectId" } })
const chain = facts({
  targets: [operation(creating, {
    object: { type: creating, id: ["projectId"] },
    needs: [{ caller: contributionOf(handling, []).caller, use: bound }],
  })],
  contributions: [contributionOf(contribution, [uses(creating), uses(write)]), answering(handling, creating, [bound])],
})

test("3: a grant for one project does not open another one, also through another plugin", async () => {
  const grants = [
    grant({ target: write, object: project("x") }),
    grant({ target: creating }),
    grant({ target: write, contribution: handling, object: project("x") }),
  ]
  const direct = await decisions({ grants }, chain, [request(write, { input: { projectId: "y" } })])
  assert.deepEqual(direct.answers, ["after-grant"])
  assert.deepEqual(direct.seen.asked[0]?.items[0]?.object, project("y"))
  const through = await decisions({ grants }, chain, [request(creating, { input: { projectId: "y" } })])
  assert.deepEqual(through.answers, ["after-grant"])
  assert.equal(through.seen.asked.length, 1)
  assert.equal(through.seen.asked[0]?.caller.contribution, handling)
  assert.deepEqual(through.seen.asked[0]?.items[0]?.object, project("y"))
})

const three = facts({
  targets: [operation(creating, {
    needs: [read, write, send].map((id) => ({ caller: contributionOf(handling, []).caller, use: uses(id, { on: "every" }) })),
  })],
  contributions: [contributionOf(contribution, [uses(creating)]), answering(handling, creating, [read, write, send].map((id) => uses(id, { on: "every" })))],
})
const threeGrants = [grant({ target: creating }), grant({ target: read, contribution: handling })]

test("4: two inner needs without a grant ask two questions before anything runs", async () => {
  const found = await decisions({ grants: threeGrants }, three, [request(creating)])
  assert.deepEqual(found.answers, ["after-grant"])
  assert.deepEqual(found.seen.asked.map(({ target }) => target).toSorted(), [send, write])
})

test("5: an inner need without the right wins and nothing is asked", async () => {
  const may = (questions: readonly { readonly action: string }[]) => questions.map(({ action }) => action !== send)
  const found = await decisions({ grants: threeGrants, may }, three, [request(creating)])
  assert.deepEqual(found.answers, ["never"])
  assert.equal(found.seen.asked.length, 0)
})

test("6: a one-time grant is bound to the input and to the first root activity", async () => {
  const input = (title: string) => ({ projectId: "p1", title })
  const once = grant({ id: "once", target: write, lasts: "once", input: digest(input("a")) })
  const call = (title: string, root: string) => request(write, { input: input(title), root })
  const found = await decisions({ grants: [once] }, user, [call("a", "r1"), call("a", "r1"), call("a", "r2"), call("b", "r1")])
  assert.deepEqual(found.answers, [true, true, "after-grant", "after-grant"])
})

test("6: a one-time grant taken meanwhile counts as if it did not exist", async () => {
  const once = grant({ id: "once", target: write, lasts: "once", input: digest({ projectId: "p1" }) })
  const found = await decisions({ grants: [once], broken: { use: () => Effect.succeed(false) } }, user, [request(write)])
  assert.deepEqual(found.answers, ["after-grant"])
  assert.equal(found.seen.asked.length, 1)
})

test("6: a look ahead at an inner need takes no one-time grant", async () => {
  const once = grant({ id: "once", target: write, contribution: handling, lasts: "once", input: digest({ projectId: "p1" }) })
  const input = { type: "object", properties: { projectId: { type: "string" } }, additionalProperties: false } as const
  const whole = capabilities.map((entry) => (entry.id === write ? { ...entry, input } : entry))
  const found = await decisions({ capabilities: whole, grants: [grant({ target: creating }), once] }, chain, [
    request(creating, { root: "r1" }), request(creating, { root: "r2" }),
    request(write, { caller: handling, root: "r2" }), request(write, { caller: handling, root: "r3" }),
  ])
  assert.deepEqual(found.answers, [true, true, true, "after-grant"])
  assert.deepEqual(found.seen.used, ["once"])
})

test("6: a one-time grant of a direct call does not pass a look ahead that does not know the whole input", async () => {
  const input = { type: "object", properties: { projectId: { type: "string" }, title: { type: "string" } }, additionalProperties: false } as const
  const titled = capabilities.map((entry) => (entry.id === write ? { ...entry, input } : entry))
  const once = grant({ id: "once", target: write, contribution: handling, lasts: "once", input: digest({ projectId: "p1" }) })
  const found = await decisions({ capabilities: titled, grants: [grant({ target: creating }), once] }, chain, [request(creating)])
  assert.deepEqual(found.answers, ["after-grant"])
  assert.equal(found.seen.asked.length, 1)
  assert.deepEqual(found.seen.used, [])
})

const limited = (only: Json | undefined, required = false) => ({
  id: send, effect: "send" as const, input: { type: "object" as const }, output: { type: "object" as const }, contract: "c",
  importance: "ordinary" as const, ...(only === undefined ? { only: { schema: limitSchema, required } } : {}),
})
const asking = (use: Json | undefined) =>
  facts({ contributions: [contributionOf(contribution, [uses(send, use === undefined ? {} : { only: use })])] })

test("7: a missing required limit, a limit nobody takes, and a wrong one are refused", async () => {
  const call = [request(send)]
  const omitted = await decisions({ capabilities: [limited(undefined, true)] }, asking(undefined), call)
  const open = await decisions({ capabilities: [limited(null)] }, asking({ to: "a" }), call)
  const wrong = await decisions({ capabilities: [limited(undefined)] }, asking({ to: 1 }), call)
  const unset = await decisions({ capabilities: [limited(undefined)] }, asking({ to: { setting: "host" } }), call)
  for (const found of [omitted, open, wrong, unset]) {
    assert.deepEqual(found.answers, ["never"])
    assert.equal(found.seen.asked.length, 0)
  }
})

test("7: a grant with a narrower limit than the use asks", async () => {
  const given = { capabilities: [limited(undefined)], grants: [grant({ target: send, limit: { to: "a" } })] }
  const narrow = await decisions(given, asking({ to: "b" }), [request(send)])
  assert.deepEqual(narrow.answers, ["after-grant"])
  assert.deepEqual(narrow.seen.asked[0]?.limit, { to: "b" })
  const same = await decisions(given, asking({ to: "a" }), [request(send)])
  assert.deepEqual(same.decisions, [{ allowed: true, limits: [{ to: "a" }], objects: "every" }])
})

test("8: what is open may be read, not changed, and not without being open", async () => {
  const open = [project("p1")]
  const found = await decisions({}, user, [request(read, { open }), request(write, { open }), request(read)])
  assert.deepEqual(found.answers, [true, "after-grant", "after-grant"])
  const inside = await decisions({ containers: inTeam }, user, [request(read, { open: [team("t")] })])
  assert.deepEqual(inside.answers, [true])
})

test("8: the object being open does not let a contribution take part", async () => {
  const taking = facts({ contributions: [contributionOf(contribution, [], { action: "observe", target: creating })], targets: chain.targets })
  const found = await decisions({}, taking, [request(creating, { takesPart: true, open: [{ type: creating, id: ["p1"] }] })])
  assert.deepEqual(found.answers, ["after-grant"])
})

test("9: trust answers ordinary questions only, and never a new pair", async () => {
  const ordinary = await decisions({ trusted: ["person:ann"] }, user, [request(write)])
  assert.deepEqual(ordinary.answers, [true])
  const important = capabilities.map((entry) => ({ ...entry, importance: "important" as const }))
  const serious = await decisions({ trusted: ["everyone"], capabilities: important }, user, [request(write)])
  assert.deepEqual(serious.answers, ["after-grant"])
  const paired = await decisions({ trusted: ["person:ann"] }, user, [request(send)],
    (access) => access.setFlows("team", new Map([["acme/notes", [{ target: send, reads: ["a"], sends: ["b"] }]]])))
  assert.deepEqual(paired.answers, ["after-grant"])
  assert.equal(paired.seen.asked[0]?.importance, "important")
})

test("10: a consented pair is allowed, one more source or destination asks", async () => {
  const consent = grant({ target: send, contribution: "acme/notes/other", reads: ["a"], sends: ["b"] })
  const own = grant({ target: send })
  const run = (reads: string[], sends: string[]) => decisions({ grants: [own, consent] }, user, [request(send)],
    (access) => access.setFlows("team", new Map([["acme/notes", [{ target: send, reads, sends }]]])))
  assert.deepEqual((await run(["a"], ["b"])).answers, [true])
  for (const found of [await run(["a", "c"], ["b"]), await run(["a"], ["b", "d"])]) {
    assert.deepEqual(found.answers, ["after-grant"])
    assert.equal(found.seen.asked[0]?.importance, "important")
    assert.equal((found.seen.asked[0]?.reads?.length ?? 0) + (found.seen.asked[0]?.sends?.length ?? 0), 3)
  }
})

test("11: a service and a lone agent get only what is for everyone", async () => {
  const mine = [grant({ target: write })]
  const all = [grant({ target: write, for: "everyone" })]
  const agent = { kind: "agent" as const, id: "bot", for: "ann" }
  const lone = { kind: "agent" as const, id: "bot" }
  const service = { kind: "service" as const, id: "ann" }
  const run = (grants: Grant[], subject: typeof agent | typeof lone | typeof service) =>
    decisions({ grants }, user, [request(write, { subject })])
  assert.deepEqual((await run(mine, agent)).answers, [true])
  for (const subject of [lone, service]) {
    const found = await run(mine, subject)
    assert.deepEqual(found.answers, ["after-grant"])
    assert.equal(found.seen.asked[0]?.for, "managers")
    assert.deepEqual((await run(all, subject)).answers, [true])
  }
})

const both = "host/projects.all"
const group = [
  ...capabilities,
  { id: both, effect: "change" as const, input: { type: "object" as const }, output: { type: "object" as const }, contract: "c",
    importance: "ordinary" as const, parts: [read, write] },
]

test("12: a group is granted and asked part by part", async () => {
  const given = facts({ contributions: [contributionOf(contribution, [uses(both)])] })
  const found = await decisions({ capabilities: group, grants: [grant({ target: read })] }, given, [request(both)])
  assert.deepEqual(found.answers, ["after-grant"])
  assert.deepEqual(found.seen.asked.map(({ target }) => target), [write])
  assert.deepEqual(found.seen.may[0]?.map(({ action }) => action), [read, write])
  const groupGrant = await decisions({ capabilities: group, grants: [grant({ target: both })] }, given, [request(both)])
  assert.deepEqual(groupGrant.answers, ["after-grant"])
})

test("13: a listing without an object shows the rows of the granted objects", async () => {
  const containers = (object: { readonly id: readonly string[] }) => (object.id[0] === "p5" ? [team("t1")] : [])
  const grants = [grant({ target: list, object: team("t1") }), grant({ target: list, object: project("p9") })]
  const fakes = neighbours({ grants, containers })
  const [decision, shown] = await withAccess(fakes, (access) => Effect.gen(function* () {
    yield* access.refresh("team", user)
    const asked = request(list, { input: {} })
    return [yield* access.decide(asked), yield* access.visible(asked, [project("p9"), project("p5"), project("p6"), project("p5")])] as const
  }))
  assert.deepEqual(decision, { allowed: true, limits: [], objects: [team("t1"), project("p9")] })
  assert.deepEqual(shown, [true, true, false, true])
  assert.equal(fakes.seen.containers, 2)
})

test("13: a no takes a row out of a yes for everything, and a failing port shows nothing", async () => {
  const grants = [grant({ target: list }), grant({ target: list, answer: "no", object: project("p2") })]
  const rows = [project("p1"), project("p2")]
  const shownBy = (script: Script) => withAccess(neighbours(script), (access) => Effect.gen(function* () {
    yield* access.refresh("team", user)
    return yield* access.visible(request(list, { input: {} }), rows)
  }))
  assert.deepEqual(await shownBy({ grants }), [true, false])
  assert.deepEqual(await shownBy({ grants, broken: { containers: () => Promise.reject(new Error("x")) } }), [false, false])
  assert.deepEqual(await shownBy({}), [false, false])
})

const own = "acme/notes/add-note"
const foreign = "bob/tasks/create-task"
const mine = facts({
  targets: [operation(own), operation(foreign), { ...operation("acme/notes/count"), kind: "state", effect: "read" }],
  contributions: [
    contributionOf(contribution, [uses(own), uses("acme/notes/count")]),
    contributionOf("acme/notes/watch", [], { action: "observe", target: own }),
    contributionOf("acme/notes/spy", [], { action: "observe", target: foreign }),
    contributionOf("acme/notes/wrap", [], { action: "wrap", target: foreign }),
  ],
})

test("14: the plugin's own things need no question, a foreign operation and a flow do", async () => {
  const found = await decisions({}, mine, [
    request(own), request("acme/notes/count"),
    request(own, { caller: "acme/notes/watch", takesPart: true }),
    request(foreign, { caller: "acme/notes/spy", takesPart: true }),
  ])
  assert.deepEqual(found.answers, [true, true, true, "after-grant"])
  const flowing = await decisions({}, mine, [request(own)],
    (access) => access.setFlows("team", new Map([["acme/notes", [{ target: own, reads: ["a"], sends: ["b"] }]]])))
  assert.deepEqual(flowing.answers, ["after-grant"])
  assert.deepEqual([flowing.seen.asked[0]?.reads, flowing.seen.asked[0]?.sends], [["a"], ["b"]])
  const wrapping = await decisions({}, mine, [request(foreign, { caller: "acme/notes/wrap", takesPart: true })],
    (access) => access.setFlows("team", new Map([["acme/notes", [{ target: foreign, reads: ["a"], sends: ["b"] }]]])))
  assert.deepEqual(wrapping.answers, ["after-grant"])
  assert.deepEqual([wrapping.seen.asked[0]?.reads, wrapping.seen.asked[0]?.sends], [["a"], ["b"]])
})

test("a direct person call of an operation is asked of the application's rights for its object", async () => {
  const noted = "acme/notes/mark"
  const open = facts({ targets: [operation(noted, { object: { type: noted, id: ["noteId"] } })] })
  const found = await decisions({ may: (questions) => questions.map(({ object }) => object?.id[0] === "p1") }, open, [
    request(noted, { caller: null, input: { noteId: "p1" } }),
    request(noted, { caller: null, input: { noteId: "p2" } }),
  ])
  assert.deepEqual(found.answers, [true, "never"])
  assert.deepEqual(found.seen.may[0]?.map(({ action, object }) => [action, object?.id[0]]), [[noted, "p1"]])
})

test("an unknown target, an undeclared one and another plugin's contribution are refused", async () => {
  const found = await decisions({ grants: [grant({ target: write })] }, user, [
    request("host/nothing"), request(write, { caller: "acme/notes/nobody" }), request("acme/other/op"),
    request(write, { takesPart: true }),
    { ...request(write), caller: { plugin: "bob/tasks", version: "1.0.0", contribution } },
  ])
  assert.deepEqual(found.answers, ["never", "never", "never", "never", "never"])
  assert.equal(found.seen.asked.length, 0)
  assert.equal(found.seen.recorded.length, 5)
})

test("without a caller only the application's rules decide", async () => {
  const found = await decisions({ may: (questions) => questions.map(({ object }) => object?.id[0] === "p1") }, user, [
    request(write, { caller: null }), request(write, { caller: null, input: { projectId: "p2" } }),
    request(write, { caller: null, input: {} }),
  ])
  assert.deepEqual(found.answers, [true, "never", "never"])
})

test("an object with several parts is compared part by part", async () => {
  const two = [{ id: write, effect: "change" as const, input: { type: "object" as const }, output: { type: "object" as const },
    contract: "c", importance: "ordinary" as const, object: { type: "repo", id: ["owner", "name"] } }]
  const grants = [grant({ target: write, object: { type: "repo", id: ["a", "b/c"] } })]
  const found = await decisions({ capabilities: two, grants }, user, [
    request(write, { input: { owner: "a", name: "b/c" } }), request(write, { input: { owner: "a/b", name: "c" } }),
  ])
  assert.deepEqual(found.answers, [true, "after-grant"])
})

test("a request that does not name its object needs the grant for all", async () => {
  const found = await decisions({ grants: [grant({ target: write, object: project("p1") })] }, user, [
    request(write, { input: {} }), request(write, { input: { projectId: null } }), request(write, { input: { projectId: ["p1"] } }),
  ])
  assert.deepEqual(found.answers, ["after-grant", "after-grant", "after-grant"])
})

test("operations that need each other end", async () => {
  const [first, second] = ["bob/tasks/first", "bob/tasks/second"]
  const needs = (id: string) => [{ caller: contributionOf(handling, []).caller, use: uses(id) }]
  const given = facts({
    targets: [operation(first, { needs: needs(second) }), operation(second, { needs: needs(first) })],
    contributions: [contributionOf(contribution, [uses(first)]), contributionOf(handling, [uses(first), uses(second)])],
  })
  const found = await decisions({ grants: [grant({ target: first })] }, given, [request(first)])
  assert.deepEqual(found.answers, [true])
})

const reading = "bob/tasks/summary"
const answered = (effect: "read" | "send" | "run", action: "handle" | "replace" = "handle") => facts({
  targets: [operation(reading, { effect, readOnly: true })],
  contributions: [
    contributionOf(contribution, [uses(reading)]),
    contributionOf(handling, [], { action, target: reading }),
  ],
})

test("15: a read-only operation that would do more than read is refused for every caller", async () => {
  const grants = [grant({ target: reading })]
  // A sending handler, a sending replacement, and `host/notify` that nobody lists: it counts as `run`.
  for (const given of [answered("send"), answered("send", "replace"), answered("run")]) {
    const found = await decisions({ grants, trusted: ["everyone"] }, given, [
      request(reading), request(reading, { caller: null }),
    ])
    assert.deepEqual(found.answers, ["never", "never"])
    assert.equal(found.seen.asked.length, 0)
  }
  assert.deepEqual((await decisions({ grants }, answered("read"), [request(reading)])).answers, [true])
})

test("15: a read-only inner operation that would do more refuses the outer one, also before its object is known", async () => {
  const given = facts({
    targets: [
      operation(creating, { needs: [{ caller: contributionOf(handling, []).caller, use: uses(reading) }] }),
      operation(reading, { effect: "send", readOnly: true, object: { type: reading, id: ["projectId"] } }),
    ],
    contributions: [contributionOf(contribution, [uses(creating)]), answering(handling, creating, [uses(reading)])],
  })
  const found = await decisions({ grants: [grant({ target: creating })] }, given, [request(creating, { input: {} })])
  assert.deepEqual(found.answers, ["never"])
  assert.equal(found.seen.asked.length, 0)
  assert.equal(found.seen.recorded[0]?.detail !== undefined, true)
})

const repo = {
  id: write, effect: "change" as const, input: { type: "object" as const }, output: { type: "object" as const },
  contract: "c", importance: "ordinary" as const, object: { type: "repo", id: ["owner", "name"] },
}

test("16: a need of an answer that does not name the whole object is refused without a question", async () => {
  const other = { type: "repo", id: ["o", "other"] }
  const grants = [grant({ target: creating }), grant({ target: write, contribution: handling, object: other })]
  const given = (use: ReturnType<typeof uses>, action: "handle" | "replace") => facts({
    targets: [operation(creating, { needs: [{ caller: contributionOf(handling, []).caller, use }] })],
    contributions: [
      contributionOf(contribution, [uses(creating)]),
      contributionOf(handling, [use], { action, target: creating }),
    ],
  })
  const input = { owner: "o", name: "other" }
  const inner = request(write, { caller: handling, input })
  const wrong = [
    uses(write), uses(write, { on: { owner: "owner" } }), uses(write, { on: { owner: "owner", nick: "name" } }),
    uses(write, { on: { owner: "owner", name: "name", more: "more" } }),
  ]
  for (const use of wrong) {
    for (const action of ["handle", "replace"] as const) {
      const found = await decisions({ capabilities: [repo], grants }, given(use, action), [
        request(creating, { input }), inner,
      ])
      assert.deepEqual(found.answers, ["never", "never"])
      assert.equal(found.seen.asked.length, 0)
    }
  }
  const whole = uses(write, { on: { owner: "owner", name: "name" } })
  assert.deepEqual((await decisions({ capabilities: [repo], grants }, given(whole, "handle"), [inner])).answers, [true])
  const all = [grant({ target: creating }), grant({ target: write, contribution: handling })]
  const every = uses(write, { on: "every" })
  const found = await decisions({ capabilities: [repo], grants: all }, given(every, "handle"), [request(creating), inner])
  assert.deepEqual(found.answers, [true, true])
})

test("16: a contribution that is no answer may call without naming the object", async () => {
  const found = await decisions({ grants: [grant({ target: write })] }, user, [request(write)])
  assert.deepEqual(found.answers, [true])
})

test("15: a sending wrapper of a read-only operation sends only with its own grant", async () => {
  const wrapper = "acme/notes/wrap"
  const given = facts({
    targets: [operation(reading, { effect: "read", readOnly: true })],
    contributions: [
      contributionOf(contribution, [uses(reading)]),
      answering(handling, reading, []),
      contributionOf(wrapper, [uses(send)], { action: "wrap", target: reading }),
    ],
  })
  const requests = [
    request(reading), request(reading, { caller: wrapper, takesPart: true }), request(send, { caller: wrapper }),
  ]
  const taking = [grant({ target: reading }), grant({ target: reading, contribution: wrapper, takesPart: true })]
  const without = await decisions({ grants: taking }, given, requests)
  assert.deepEqual(without.answers, [true, true, "after-grant"])
  const granted = await decisions({ grants: [...taking, grant({ target: send, contribution: wrapper })] }, given, requests)
  assert.deepEqual(granted.answers, [true, true, true])
})

test("a no for everything takes back the pair consent of a yes", async () => {
  const flows = (access: Access) => access.setFlows("team", new Map([["acme/notes", [{ target: list, reads: ["a"], sends: ["b"] }]]]))
  const yes = grant({ target: list, reads: ["a"], sends: ["b"] })
  const row = grant({ target: list, object: project("p1") })
  const allowed = await decisions({ grants: [yes, row] }, user, [request(list, { input: {} })], flows)
  assert.deepEqual(allowed.answers, [true])
  const no = grant({ target: list, answer: "no" })
  const taken = await decisions({ grants: [yes, row, no] }, user, [request(list, { input: {} })], flows)
  assert.deepEqual(taken.answers, ["after-grant"])
})

test("a consent to take part is no consent to call, and the other way round", async () => {
  const taking = "acme/notes/both"
  const given = facts({
    targets: [operation(foreign)],
    contributions: [contributionOf(taking, [uses(foreign)], { action: "observe", target: foreign })],
  })
  const requests = [request(foreign, { caller: taking }), request(foreign, { caller: taking, takesPart: true })]
  const run = (grants: Grant[]) => decisions({ grants }, given, requests)
  const call = (answer: Grant["answer"]) => grant({ target: foreign, contribution: taking, answer })
  const part = (answer: Grant["answer"]) => grant({ target: foreign, contribution: taking, answer, takesPart: true })
  assert.deepEqual((await run([call("yes")])).answers, [true, "after-grant"])
  assert.deepEqual((await run([part("yes")])).answers, ["after-grant", true])
  assert.deepEqual((await run([call("yes"), part("no")])).answers, [true, "never"])
  assert.deepEqual((await run([part("yes"), call("no")])).answers, ["never", true])
})

// Actions tell a port that did not answer from a "no" by this reason.
test("grants that cannot be read refuse with the reason `storage`", async () => {
  const broken = { of: () => Effect.fail(new StorageFailed({ cause: "down" })) }
  const found = await withAccess(neighbours({ broken }), (access) => Effect.gen(function* () {
    yield* access.refresh("team", mine)
    return yield* access.decide(request(foreign, { caller: "acme/notes/spy", takesPart: true }))
  }))
  assert.deepEqual(found, { allowed: false, retry: "never", reason: "storage" })
})
