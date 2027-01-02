import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Queue } from "effect"
import { HostError } from "../../../src/features/commands/contracts/host-error.ts"
import type { ReviewAccess } from "../../../src/features/commands/contracts/review-access.ts"
import type { ServerMessage } from "../../../src/features/connections/contracts/messages.ts"
import { neighbours, prepareFeature, Roots } from "./module-support.ts"

const channel = () => Effect.map(Queue.unbounded<ServerMessage>(), (queue) => ({
  send: (text: string): void => { Queue.offerUnsafe(queue, JSON.parse(text) as ServerMessage) }, next: Queue.take(queue),
}))

test("review requests bind the authenticated actor and exact connection, and detach on close", async () => {
  const fake = neighbours(), received: { readonly actor: string; readonly access: ReviewAccess }[] = [], cleared: string[] = []
  const area = { ...fake.area,
    preview: (_source: string, by: { readonly id: string }, access: ReviewAccess) => Effect.suspend(() => {
      received.push({ actor: by.id, access })
      return Effect.fail(new HostError("recorded-review"))
    }),
    closeReviews: (id: string) => { cleared.push(id) },
  }
  const prepared = await prepareFeature(Effect.succeed({ ...fake.dependencies,
    commands: { ...fake.dependencies.commands, area: () => Effect.succeed(area) } }))
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") return
  await Effect.runPromise(Effect.provide(Effect.gen(function* () {
    const { feature } = yield* Roots
    const first = yield* channel(), second = yield* channel()
    const alice = yield* feature.open({ area: "work", by: { kind: "person", id: "alice" }, send: first.send })
    const bob = yield* feature.open({ area: "work", by: { kind: "person", id: "bob" }, send: second.send })
    for (const [connection, wire] of [[alice, first], [bob, second]] as const) {
      connection.receive(JSON.stringify({ kind: "hello", format: 1 })); yield* wire.next
      connection.receive(JSON.stringify({ kind: "ask", id: 1, command: "preview", args: { source: "file:plugin.tgz" } }))
      assert.equal((yield* wire.next).kind, "refused")
    }
    const [a, b] = received
    assert.ok(a !== undefined && b !== undefined)
    assert.deepEqual(received.map((item) => item.actor), ["alice", "bob"])
    assert.notEqual(a.access.connection, b.access.connection)
    assert.equal(a.access.current(), true)
    yield* Effect.promise(alice.close)
    assert.equal(a.access.current(), false)
    assert.equal(b.access.current(), true)
    assert.deepEqual(cleared, [a.access.connection])
    yield* Effect.promise(bob.close)
    assert.deepEqual(cleared, [a.access.connection, b.access.connection])
  }), prepared.prepared.layer(Roots)))
  assert.equal(fake.subscriptions(), 0)
})
