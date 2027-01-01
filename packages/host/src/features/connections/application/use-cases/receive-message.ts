import { Cause, Effect, Scope } from "effect"
import type { Incoming } from "../../domain/messages.ts"
import type { Active, Session } from "../records/connection.ts"
import { answerAsk } from "./answer-ask.ts"
import { serveTopic } from "./serve-topic.ts"
import { serveAsset } from "./serve-asset.ts"

const malformed = (session: Session): void => {
  session.emit({ kind: "refused", id: 0, code: "bad-message", retry: "never" })
  session.execution.fork(session.shutdown())
}

function admit(session: Session, message: Extract<Incoming, { readonly kind: "watch" | "ask" | "asset" }>): void {
  if (message.id <= session.last) { malformed(session); return }
  session.last = message.id
  const kind = message.kind
  const limit = kind === "watch" ? 1000 : kind === "asset" ? 1 : 100
  if ([...session.active.values()].filter((entry) => entry.kind === kind).length >= limit) {
    session.emit({ kind: "refused", id: message.id, code: "limited", retry: "later" })
    return
  }
  // Reserve before forking: a stop in the next receive cannot race scope acquisition.
  const scope = Scope.forkUnsafe(session.scope)
  const entry: Active = { id: message.id, kind, scope, live: true }
  session.active.set(entry.id, entry)
  session.execution.fork(Effect.gen(function* () {
    if (!entry.live || session.closed) {return}
    const work = message.kind === "watch" ? serveTopic(session, { entry, topic: message.topic })
      : message.kind === "asset" ? serveAsset(session, entry, message) : answerAsk(session, { entry, request: message })
    yield* Effect.forkIn(work.pipe(Effect.catchCause((cause) => Effect.sync(() => { session.refuse(entry, session.execution.refusal(Cause.squash(cause))) }))), scope)
  }))
}

export function receiveMessage(session: Session, message: Incoming | undefined): void {
  if (session.closed) {return}
  if (message === undefined) { malformed(session); return }
  if (!session.ready) {
    if (message.kind !== "hello") { malformed(session); return }
    if (message.format !== 1) {
      session.emit({ kind: "refused-format", format: 1 })
      session.execution.fork(session.shutdown())
      return
    }
    session.ready = true
    session.emit({ kind: "ready" })
    return
  }
  if (message.kind === "hello") { malformed(session); return }
  if (message.kind === "asset-ack") {
    const waiting = session.assetAcks.get(message.id)
    if (waiting !== undefined) { if (waiting.armed && waiting.offset === message.offset) {waiting.accept();} else {waiting.reject()} }
    return
  }
  if (message.kind !== "stop") { admit(session, message); return }
  if (message.id > session.last) { malformed(session); return }
  const entry = session.active.get(message.id)
  if (entry !== undefined) {session.finish(entry)}
}
