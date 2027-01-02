import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import { Cause, Effect, Exit, Queue, Scope } from "effect"
import type { Watched } from "../../domain/messages.ts"
import type { Active, Session } from "../records/connection.ts"

export function serveTopic(session: Session, input: { readonly entry: Active; readonly topic: Watched }): Effect.Effect<void> {
  return Effect.gen(function* () {
    const { entry, topic } = input
    const changes = yield* Queue.sliding<void>(1)
    let version = 0
    let previous: string | undefined
    const changed = (): void => { version += 1; Queue.offerUnsafe(changes, void 0) }
    const value = (payload: Json): void => {
      if (!entry.live || session.closed) {return}
      const current = canonicalJson(payload)
      if (current !== previous) { previous = current; session.emit({ kind: "value", id: entry.id, value: payload }) }
    }
    const refused = (error: unknown): void => { session.refuse(entry, session.execution.refusal(error)) }
    const subscribed = yield* Effect.exit(session.page.observe(topic, { changed, value, refused }).pipe(Effect.provideService(Scope.Scope, entry.scope)))
    if (Exit.isFailure(subscribed)) { refused(Cause.squash(subscribed.cause)); return }
    if (topic.part === "state") {return}
    changed()
    const isLive = () => entry.live && !session.closed
    while (isLive()) {
      yield* Queue.take(changes)
      const captured = version
      const result = yield* Effect.exit(session.page.read(topic))
      if (!isLive() || captured !== version) {continue}
      if (Exit.isFailure(result)) { refused(Cause.squash(result.cause)); return }
      value(result.value)
    }
  })
}
