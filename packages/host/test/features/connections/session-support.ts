import { Effect, Queue } from "effect"
import type { Page } from "../../../src/features/connections/application/ports/page.ts"
import { openSession } from "../../../src/features/connections/application/records/open-session.ts"
import type { ServerMessage } from "../../../src/features/connections/contracts/messages.ts"
import { refusalOf } from "../../../src/features/connections/composition/refusal.ts"
import { HostError } from "../../../src/features/commands/contracts/host-error.ts"
import type { AssetDelivery } from "../../../src/features/connections/index.ts"

let claimSequence = 0
export const harness = (page: Page, beforeSend: () => void = () => {}, assets?: AssetDelivery,
  resourceUnavailable: (error: unknown) => boolean = () => false) => Effect.gen(function* () {
  const context = yield* Effect.context<never>()
  const scope = yield* Effect.scope
  const frames = yield* Queue.unbounded<ServerMessage>()
  const sent: ServerMessage[] = []
  const reports: string[] = []
  const scoped: Page = { ...page, claimFile: (request, scope) => {
    if (request.view !== scope.view || request.part !== scope.part) return Effect.fail(new HostError("unavailable"))
    return Effect.flatMap(page.assetFile(request), file => file.packageDigest === scope.packageDigest
      ? Effect.succeed(file) : Effect.fail(new HostError("unavailable")))
  } }
  const connection = openSession(scoped, (text) => {
    beforeSend()
    const message = JSON.parse(text) as ServerMessage
    sent.push(message)
    Queue.offerUnsafe(frames, message)
  }, {
    newClaim: () => `test-claim-${++claimSequence}`,
    resourceUnavailable,
    fork: (work) => { Effect.runForkWith(context)(Effect.forkIn(work, scope)) },
    run: Effect.runPromiseWith(context), refusal: refusalOf, report: (code) => { reports.push(code) },
    failure: (code, retry) => new HostError(code, undefined, code, retry),
    released: () => {},
  }, assets, assets === undefined ? undefined : { packageDigest: `sha256:${"1".repeat(64)}`, contribution: "a/p/view", view: 0, part: "web" })
  yield* Effect.addFinalizer(() => Effect.promise(connection.close))
  return {
    connection, sent, reports,
    receive: (message: object): void => connection.receive(JSON.stringify(message)),
    next: Queue.take(frames),
    hello: Effect.gen(function* () { connection.receive('{"kind":"hello","format":1}'); return yield* Queue.take(frames) }),
  }
})

export const idlePage = (): Page => ({
  read: () => Effect.succeed([]), observe: () => Effect.void, ask: () => Effect.succeed(null),
  assetFile: () => Effect.fail(new HostError("unavailable")), claimFile: () => Effect.fail(new HostError("unavailable")), sourceCurrent: () => true,
  onSourceRevoked: () => () => {}, clear: () => {},
})
