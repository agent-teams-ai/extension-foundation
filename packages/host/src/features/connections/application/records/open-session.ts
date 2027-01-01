import { Effect, Exit, Option, Scope } from "effect"
import type { Execution, Page } from "../ports/page.ts"
import type { PluginFile } from "@extension-foundation/core"
import type { Active, Session } from "./connection.ts"
import type { AssetDelivery } from "../../domain/asset.ts"
import { assetClaims } from "./asset-claims.ts"
import { encodedSize, FRAME_LIMIT, parseMessage } from "../../domain/messages.ts"
import { receiveMessage } from "../use-cases/receive-message.ts"

function emitter(session: Session): (message: object) => boolean {
  return (message) => {
    if (session.closed) { return false }
    try {
      let text = JSON.stringify(message)
      if (encodedSize(text) > FRAME_LIMIT) {
        if (!("id" in message) || typeof message.id !== "number") { throw new Error("oversized-frame") }
        text = JSON.stringify({ kind: "refused", id: message.id, code: "too-large", retry: "never" })
        const entry = session.active.get(message.id)
        if (entry !== undefined) { session.finish(entry) }
      }
      session.send(text)
      return true
    } catch {
      session.execution.report("connection-send-failed")
      session.execution.fork(session.shutdown())
      return false
    }
  }
}

export function openSession(page: Page, send: (text: string) => void, execution: Execution,
  delivery: { readonly assets?: AssetDelivery; readonly claimsEnabled?: boolean } = {}) {
  const { assets, claimsEnabled = false } = delivery
  const closing = new Map<Scope.Closeable, Promise<void>>()
  const scope = Scope.makeUnsafe("parallel")
  let actual: Promise<void> | undefined
  let cleanup: Promise<void> | undefined
  const session: Session = {
    scope, page, execution, send, ...(assets === undefined ? {} : { assets }), assetAcks: new Map(), active: new Map(), closed: false, ready: false, last: 0,
    emit: (message) => emitter(session)(message),
    finish: (entry: Active) => {
      if (!entry.live) { return }
      entry.live = false
      const release = execution.run(Scope.close(entry.scope, Exit.void))
      closing.set(entry.scope, release)
      const releaseFailed = () => { execution.report("connection-cleanup-failed") }
      // Closing delivery does not release capacity while a finalizer still owns work.
      void release.then(() => {
        closing.delete(entry.scope)
        session.active.delete(entry.id)
        if (entry.kind === "asset" && entry.terminal !== true && !session.closed) {session.emit({ kind: "asset-aborted", id: entry.id })}
        return null
      }, releaseFailed)
    },
    refuse: (entry, refusal) => {
      if (!entry.live || session.closed) { return }
      entry.terminal = true
      session.emit({ kind: "refused", id: entry.id, ...refusal })
      session.finish(entry)
    },
    shutdown: () => {
      if (!session.closed) {
        session.closed = true
        page.clear()
        for (const entry of session.active.values()) { session.finish(entry) }
        actual = (async () => {
          await Promise.all([claims?.close(), ...closing.values()])
          await execution.run(Scope.close(scope, Exit.void))
        })()
        void actual.then(execution.released, () => {})
      }
      if (cleanup !== undefined) { return Effect.promise(() => cleanup ?? Promise.resolve()) }
      // The native close flights keep their custody after this bounded observer ends.
      const work = Effect.tryPromise({ try: () => actual ?? Promise.resolve(), catch: () => execution.failure("connection-cleanup-failed") }).pipe(
        Effect.timeoutOption(1000),
        Effect.flatMap((result) => Option.isNone(result) ? Effect.fail(execution.failure("connection-cleanup-pending")) : Effect.void),
      )
      cleanup = execution.run(work)
      const observer = cleanup
      const clearCleanup = () => { if (cleanup === observer) { cleanup = undefined } }
      const cleanupFailed = () => {
        execution.report("connection-cleanup-pending")
        clearCleanup()
      }
      void observer.then(clearCleanup, cleanupFailed)
      return Effect.promise(() => cleanup ?? Promise.resolve())
    },
  }
  const claims = claimsEnabled && assets !== undefined ? assetClaims(session) : undefined
  const closeOwned = (owned: Scope.Closeable): Promise<void> => {
    const previous = closing.get(owned)
    if (previous !== undefined) {return previous}
    const release = execution.run(Scope.close(owned, Exit.void))
    closing.set(owned, release)
    void release.then(() => { closing.delete(owned) }, () => { execution.report("connection-cleanup-failed") })
    return release
  }
  return {
    scope,
    closeOwned,
    childClaims: (input: { readonly current: () => boolean; readonly file: (view: number, part: "web" | "style") => Effect.Effect<PluginFile, unknown> }) => {
      // This reference is private to the trusted child facet and is never exposed to the page.
      const reference = execution.newClaim()
      const permitted = (candidate: string) => !session.closed && candidate === reference && input.current()
      const file: Page["assetFile"] = (request) => Effect.suspend(() => !permitted(request.from.reference)
        ? Effect.fail(execution.failure("unavailable"))
        : Effect.flatMap(input.file(request.view, request.part), (value) => permitted(request.from.reference)
          ? Effect.succeed(value) : Effect.fail(execution.failure("unavailable"))))
      const child = assetClaims({ ...session, page: { ...page, assetFile: file, claimFile: file,
        sourceCurrent: permitted, onSourceRevoked: () => () => {} } })
      return { issue: (view: number, part: "web" | "style") => child.issue({ from: { reference }, view, part }),
        consume: child.consume, ack: child.ack, stop: child.stop, close: child.close }
    },
    receive: (text: string): void => { receiveMessage(session, parseMessage(text)) },
    close: (): Promise<void> => { session.shutdown(); return cleanup ?? actual ?? Promise.resolve() },
    ...(claims === undefined ? {} : { claims: Object.freeze({ issue: claims.issue, consume: claims.consume, ack: claims.ack, stop: claims.stop }) }),
  }
}
