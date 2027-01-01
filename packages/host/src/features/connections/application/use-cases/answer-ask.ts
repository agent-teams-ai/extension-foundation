import { Cause, Effect, Exit, Scope } from "effect"
import type { Ask } from "../../domain/messages.ts"
import { sourceAnswer } from "../ports/page.ts"
import type { Active, Session } from "../records/connection.ts"

export function answerAsk(session: Session, input: { readonly entry: Active; readonly request: Ask }): Effect.Effect<void> {
  return Effect.gen(function* () {
    const { entry, request } = input
    const exit = yield* Effect.exit(session.page.ask(request).pipe(Effect.provideService(Scope.Scope, entry.scope)))
    if (!entry.live || session.closed) {return}
    if (Exit.isSuccess(exit)) {
      const answer = exit.value
      if (typeof answer === "object" && answer !== null && sourceAnswer in answer) {
        if (!session.page.sourceCurrent(answer.reference) || !answer.current()) {
          session.refuse(entry, { code: "unavailable", retry: "later" })
        } else {session.emit({ kind: "answer", id: entry.id, value: answer.value })}
      } else {session.emit({ kind: "answer", id: entry.id, value: answer })}
    }
    else {session.refuse(entry, session.execution.refusal(Cause.squash(exit.cause)))}
    session.finish(entry)
  })
}
