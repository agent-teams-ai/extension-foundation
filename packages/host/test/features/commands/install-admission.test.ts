import assert from "node:assert/strict"
import test from "node:test"
import { Data, Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { installAdmission } from "../../../src/features/commands/application/use-cases/admit-install.ts"
import { captureReviewAccess } from "../../../src/features/commands/application/records/review-access.ts"
import type { AdmissionFacts, PendingDraft } from "../../../src/features/commands/application/ports/records.ts"
import type { Guarding } from "../../../src/features/commands/application/records/guard.ts"

class Refused extends Data.TaggedError("Refused")<{ readonly code: string }> {}
const by = { kind: "person", id: "ann" } as const, key = { area: "work", plugin: "a/plugin" }
const draft: PendingDraft = { binding: { operation: "original", by, action: "install", choice: "fresh" }, installationId: "life", basis: "basis",
  request: { domainId: "domain", attemptId: "original", basis: "basis", candidate: { generationId: "generation", closureId: "digest", contract: { id: "plugin", revision: "1" }, profile: "cooperative-operation-v1" } } }
const facts: AdmissionFacts = { key, binding: { ...draft.binding, acceptedAt: 0, expiresAt: 100_000 }, installationId: "life", request: draft.request }
const failures = { refused: (code: string) => new Refused({ code }), storage: () => new Refused({ code: "storage" }),
  revision: () => new Refused({ code: "revision-changed" }), notFound: () => new Refused({ code: "not-found" }) }

test("the publication callback denies revoked management after its async wait and rejects another lifetime", async () => {
  await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
    const entered = yield* Deferred.make<void>(), release = yield* Deferred.make<void>()
    let authorized = true, reads = 0
    const guarding: Guarding = { failures, permissions: { history: { decided: () => Effect.die("unexpected"), activities: () => Effect.die("unexpected") },
      rights: { may: async () => { reads += 1; await Effect.runPromise(Deferred.succeed(entered, undefined)); await Effect.runPromise(Deferred.await(release)); return [authorized] } } } }
    const admit = installAdmission(guarding, { key, draft, current: () => true, access: captureReviewAccess("page", () => true), reviewDeadline: 100_000, hostOpen: Effect.void }, false)
    const blocked = yield* Effect.forkChild(Effect.flip(admit(facts)))
    yield* Deferred.await(entered)
    authorized = false
    yield* Deferred.succeed(release, undefined)
    const denied = yield* Fiber.join(blocked)
    assert.ok(denied instanceof Refused)
    assert.equal(denied.code, "not-allowed")
    const wrong = yield* Effect.flip(admit({ ...facts, installationId: "other-life" }))
    assert.ok(wrong instanceof Refused)
    assert.equal(wrong.code, "revision-changed")
    assert.equal(reads, 1)
  })).pipe(Effect.provide(TestClock.layer())))
})

test("a changed reviewed context during an allowed final authorization is denied synchronously", async () => {
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
  let current = true
  const guarding: Guarding = { failures, permissions: { history: { decided: () => Effect.die("unexpected"), activities: () => Effect.die("unexpected") },
    rights: { may: async () => { entered.resolve(); await release.promise; return [true] } } } }
  const admit = installAdmission(guarding, { key, draft, current: () => current, access: captureReviewAccess("page", () => true),
    reviewDeadline: 100_000, hostOpen: Effect.void }, false)
  const result = Effect.runPromise(Effect.flip(admit(facts)))
  await entered.promise
  current = false
  release.resolve()
  const denied = await result
  assert.ok(denied instanceof Refused)
  assert.equal(denied.code, "revision-changed")
})

test("capturing an admission retains the original live predicate and cannot be omitted", () => {
  let open = true
  const supplied = { connection: "page", current: () => open }
  const access = captureReviewAccess(supplied.connection, supplied.current)
  supplied.current = () => true
  open = false
  assert.equal(access.current(), false)
  assert.equal(Object.isFrozen(access), true)
  if (false) {
    // @ts-expect-error Protected application calls require the captured admission, not a mutable public facet.
    const missingCapture: ReturnType<typeof captureReviewAccess> = supplied
    void missingCapture
  }
})
