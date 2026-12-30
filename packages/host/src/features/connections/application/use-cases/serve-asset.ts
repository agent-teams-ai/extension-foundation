import { Cause, Effect, Exit, Scope } from "effect"
import type { AssetRequest } from "../../domain/messages.ts"
import type { Active, Session } from "../records/connection.ts"
import { transferAsset, type Transfer } from "../records/asset-transfer.ts"

/** Host's request scope retains the lease until native work and outbound writes settle. */
export function serveAsset(session: Session, entry: Active, request: AssetRequest): Effect.Effect<void> {
  return Effect.gen(function* () {
    const transfer: Transfer = { session, entry, request, abort: new AbortController(), cleanupFailed: false }
    let flight: Promise<void> = Promise.resolve()
    yield* Effect.addFinalizer(() => Effect.promise(async () => {
      transfer.abort.abort()
      await flight.catch(() => {})
      if (transfer.cleanupFailed) {throw new Error("asset-cleanup-failed")}
    }))
    flight = transferAsset(transfer)
    const exit = yield* Effect.exit(Effect.tryPromise({ try: () => flight, catch: (error) => error }))
    if (!entry.live || session.closed) {return}
    if (Exit.isSuccess(exit)) { entry.terminal = true; session.finish(entry) }
    else {session.refuse(entry, session.execution.refusal(Cause.squash(exit.cause)))}
  }).pipe(Effect.provideService(Scope.Scope, entry.scope))
}
