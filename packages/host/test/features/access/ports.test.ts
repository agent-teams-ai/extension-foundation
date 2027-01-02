import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import {
  contributionOf, digest, facts, grant, late, neighbours, outcome, request, send, team, withAccess,
} from "./support.ts"
import type { Broken, Script } from "./support.ts"

const input = { projectId: "p1" }
const sending = { id: send, only: { to: { setting: "host" } } }
const mail = { id: send, effect: "send" as const, input: { type: "object" as const }, output: { type: "object" as const }, contract: "c", importance: "ordinary" as const, object: { type: "project", id: ["projectId"] }, only: { schema: { type: "object" as const }, required: false } }

// Needs every port: settings for the limit, a one-time grant on a container, rights for the object.
const script = (broken: Broken = {}, extra: Partial<Script> = {}): Script => ({
  capabilities: [mail],
  settings: { host: "a.example" },
  containers: () => [team("t")],
  grants: [grant({ id: "once", target: send, object: team("t"), lasts: "once", input: digest(input) })],
  broken,
  ...extra,
})

const run = async (given: Script) => {
  const fakes = neighbours(given)
  const decision = await withAccess(fakes, (access) => Effect.gen(function* () {
    yield* access.refresh("team", facts({ contributions: [contributionOf("acme/notes/main", [sending])] }))
    return yield* late(access.decide(request(send, { input })))
  }))
  return { decision, ...fakes }
}

test("a missing actual caller binding never falls back to the current facts for a settings limit", async () => {
  let reads = 0
  const fakes = neighbours(script({ read: () => { reads += 1; return Effect.succeed({ host: "fresh.example" }) } }))
  await withAccess(fakes, (access) => Effect.gen(function* () {
    yield* access.refresh("team", facts({ contributions: [contributionOf("acme/notes/main", [sending])],
      installations: [{ plugin: "acme/notes", installationId: "fresh" }],
    }))
    const { installationId: _missing, ...unbound } = request(send, { input })
    assert.equal(outcome(yield* access.decide(unbound)), "never")
    assert.equal(reads, 0)
    assert.equal(fakes.seen.asked.length, 0)
  }))
})

test("with every port working the request is allowed", async () => {
  const { decision, seen } = await run(script())
  assert.deepEqual(decision, { allowed: true, limits: [{ to: "a.example" }], objects: "every" })
  assert.deepEqual(seen.used, ["once"])
})

const hang = () => new Promise<never>(() => {})
const failures: readonly (readonly [string, Broken])[] = [
  ["capabilities.list throws", { list: () => { throw new Error("x") } }],
  ["rights.may throws", { may: () => { throw new Error("x") } }],
  ["rights.may rejects", { may: () => Promise.reject(new Error("x")) }],
  ["rights.may never answers", { may: hang }],
  ["rights.may answers too short", { may: async () => [] }],
  ["rights.may answers with a truthy value", { may: (async () => [1]) as never }],
  ["rights.containers throws", { containers: () => { throw new Error("x") } }],
  ["rights.containers rejects", { containers: () => Promise.reject(new Error("x")) }],
  ["rights.containers never answers", { containers: hang }],
  ["rights.containers answers junk", { containers: (async () => [{ type: "team" }]) as never }],
  ["grants.of throws", { of: () => { throw new Error("x") } }],
  ["grants.of fails", { of: () => Effect.fail("x") as never }],
  ["grants.of dies", { of: () => Effect.die("x") }],
  ["grants.of never answers", { of: () => Effect.never }],
  ["grants.of answers junk", { of: () => Effect.succeed({}) as never }],
  ["grants.use throws", { use: () => { throw new Error("x") } }],
  ["grants.use fails", { use: () => Effect.fail("x") as never }],
  ["grants.use never answers", { use: () => Effect.never }],
  ["grants.use answers a truthy value", { use: () => Effect.succeed("yes" as never) }],
  ["settings.read throws", { read: () => { throw new Error("x") } }],
  ["settings.read fails", { read: () => Effect.fail("x") as never }],
  ["settings.read never answers", { read: () => Effect.never }],
  ["settings.read answers junk", { read: () => Effect.succeed(null as never) }],
]

for (const [name, broken] of failures) {
  test(`refused: ${name}`, async () => {
    const { decision, seen } = await run(script(broken))
    assert.equal(outcome(decision) === true, false)
    assert.equal("limits" in decision, false)
    assert.equal(seen.recorded.at(-1)?.code, "denied")
  })
}

for (const [name, record] of [
  ["throws", () => { throw new Error("x") }],
  ["dies", () => Effect.die("x")],
  ["never answers", () => Effect.never],
] as const) {
  test(`a refusal stays one when diagnostics ${name}`, async () => {
    const { decision } = await run(script({ record }, { may: () => [false] }))
    assert.equal(outcome(decision), "never")
  })
}

for (const [name, ask] of [
  ["throws", () => { throw new Error("x") }],
  ["fails", () => Effect.fail("x") as never],
  ["never answers", () => Effect.never],
] as const) {
  test(`refused for good when questions.ask ${name}`, async () => {
    const { decision, seen } = await run(script({ ask }, { grants: [] }))
    assert.equal(outcome(decision), "never")
    assert.equal(seen.recorded.at(-1)?.detail !== undefined, true)
  })
}

test("a full queue of questions is still a refusal that a grant can change", async () => {
  const { decision } = await run(script({ ask: () => Effect.succeed("limited") }, { grants: [] }))
  assert.equal(outcome(decision), "after-grant")
})


const holes: readonly (readonly [string, Broken])[] = [
  ["rights.may answers only holes", { may: (async () => new Array<boolean>(1)) }],
  ["rights.containers answers only holes", { containers: (async () => new Array<never>(1)) }],
  ["rights.containers answers an object with a hole in its ID", { containers: async () => [{ type: "team", id: new Array<string>(1) }] }],
]

for (const [name, broken] of holes) {
  test(`refused: ${name}`, async () => {
    const { decision } = await run(script(broken))
    assert.equal(outcome(decision), "never")
  })
}

test("refused: an answer with one hole among the yeses", async () => {
  const group = { id: "host/mail.all", effect: "send" as const, input: mail.input, output: mail.output, contract: "c",
    importance: "ordinary" as const, parts: [send, "host/mail.other"] }
  const fakes = neighbours({
    capabilities: [group, mail, { ...mail, id: "host/mail.other" }],
    may: () => Object.assign(new Array<boolean>(2), { 1: true }),
  })
  const decision = await withAccess(fakes, (access) => access.decide(request(group.id, { caller: null })))
  assert.equal(outcome(decision), "never")
})
