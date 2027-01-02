import assert from "node:assert/strict"
import test from "node:test"
import { createReviews } from "../../../src/features/commands/application/records/reviews.ts"
import type { ReviewedChange, ReviewReference } from "../../../src/features/commands/application/records/reviews.ts"

const source = { area: "team", plugin: "x/plugin", by: { kind: "person", id: "alice" }, connection: "connection" } as const
const change = (): ReviewedChange => ({ ...source, action: "rollback", choices: ["keep", "before-update"],
  facts: { installationId: "installation", generationId: "old", revision: "basis", target: "digest", data: "set" } })
const issue = (reviews: ReturnType<typeof createReviews>, value = change(), now = 0): ReviewReference => {
  const result = reviews.issue(value, now, now + 100)
  if ("ok" in result) throw new Error(result.code)
  return result
}
const setup = () => {
  let identity = 0
  return createReviews(() => `opaque-${++identity}`)
}

test("review facts are Host-owned and first choice is bound to one operation", () => {
  const reviews = setup()
  const displayed = change()
  const reference = issue(reviews, displayed)
  assert.notEqual(reference.preview, reference.operation)
  if (typeof displayed.facts === "object" && displayed.facts !== null) Object.assign(displayed.facts, { target: "tampered" })
  const request = { source, action: "rollback", choice: "keep", facts: change().facts } as const
  const first = reviews.claim(reference.preview, request, 1)
  if (!first.ok) throw new Error(first.code)
  assert.equal(first.ok, true)
  assert.equal(first.operation, reference.operation)
  assert.equal(first.replayed, false)
  const replay = reviews.claim(reference.preview, request, 2)
  if (!replay.ok) throw new Error(replay.code)
  assert.equal(replay.ok, true)
  assert.equal(replay.operation, first.operation)
  assert.equal(replay.replayed, true)
  assert.deepEqual(reviews.claim(reference.preview, { ...request, choice: "before-update" }, 3), { ok: false, code: "review-mismatch" })
})

test("actor, connection, action, choice and fresh Host facts all fence submission", () => {
  const reviews = setup()
  const reference = issue(reviews)
  const request = { source, action: "rollback", choice: "keep", facts: change().facts } as const
  for (const changed of [
    { ...request, source: { ...source, by: { kind: "person", id: "bob" } as const } },
    { ...request, source: { ...source, connection: "new-connection" } },
    { ...request, action: "update" as const },
    { ...request, choice: "unoffered" },
    { ...request, facts: { ...source, revision: "changed" } },
  ]) assert.deepEqual(reviews.claim(reference.preview, changed, 1), { ok: false, code: "review-mismatch" })
  assert.equal(reviews.claim(reference.preview, request, 2).ok, true)
})

test("expiry and disconnect invalidate review only; capacity never evicts another reviewed change", () => {
  const reviews = setup()
  const request = { source, action: "rollback", choice: "keep", facts: change().facts } as const
  const expired = issue(reviews)
  assert.deepEqual(reviews.claim(expired.preview, request, 100), { ok: false, code: "stale-review" })
  const disconnected = issue(reviews, change(), 100)
  reviews.disconnect(source.connection)
  assert.deepEqual(reviews.claim(disconnected.preview, request, 101), { ok: false, code: "stale-review" })
  const retained = issue(reviews, change(), 101)
  for (let count = 1; count < 256; count += 1) issue(reviews, change(), 101)
  assert.deepEqual(reviews.issue(change(), 102, 200), { ok: false, code: "review-capacity" })
  assert.equal(reviews.claim(retained.preview, request, 102).ok, true)
})


test("choice references retain a Host-owned snapshot and expire under the existing owner", () => {
  const reviews = setup()
  const snapshot = { target: "x/plugin/action", contribution: "x/plugin/replace", revision: 0,
    slots: [{ plugin: "x/plugin", condition: "c", installationId: "i", generationId: "g", headRevision: "h", digest: "d" }] }
  const reference = issue(reviews, { ...source, action: "choose", choices: ["choose"], facts: snapshot, choiceSnapshot: snapshot })
  snapshot.slots[0]!.condition = "changed"
  const inspected = reviews.inspect(reference.preview, source, 1)
  assert.ok(inspected.ok)
  assert.equal(inspected.change.choiceSnapshot?.slots[0]?.condition, "c")
  assert.deepEqual(reviews.inspect(reference.preview, source, 100), { ok: false, code: "stale-review" })
})
