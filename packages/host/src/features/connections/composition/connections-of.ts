import type { AssetDelivery } from "../domain/asset.ts"
import { newReference } from "../adapters/reference.ts"
import { Effect, Exit } from "effect"
import type { Context } from "effect"
import type { FactoryDependencies } from "@get-modular/assembly"
import type { Connections, Connection } from "../contracts/connections.ts"
import type { ConnectionsPorts } from "./connections.contracts.ts"
import type { connectionsDeclaration } from "./connections.declaration.ts"
import type { PageSignals } from "./page-port.ts"
import { pagePort } from "./page-port.ts"
import { sourceReferences } from "./sources.ts"
import { openSession } from "../application/records/open-session.ts"
import { refusalOf } from "./refusal.ts"
import { snapshotDraftFields } from "../domain/draft-policy.ts"
import { HostError } from "../../commands/contracts/host-error.ts"
import { PluginFileUnavailable } from "../../plugin-instance/contracts/files.ts"

function settingsSignals() {
  const areas = new Map<string, Set<() => void>>()
  return {
    observe: (area: string, listener: () => void) => Effect.acquireRelease(
      Effect.sync(() => { const set = areas.get(area) ?? new Set(); set.add(listener); areas.set(area, set) }),
      () => Effect.sync(() => { const set = areas.get(area); set?.delete(listener); if (set?.size === 0) { areas.delete(area) } }),
    ),
    changed: (area: string): void => { for (const listener of areas.get(area) ?? []) { listener() } },
  }
}
export function connectionsOf(dependencies: FactoryDependencies<ConnectionsPorts, typeof connectionsDeclaration>, context: Context.Context<never>) {
  const commands = dependencies.commands
  const questions = dependencies.questions
  const grants = dependencies.grants
  const { "place-choices": choices } = dependencies
  const settings = settingsSignals()
  const sessions = new Set<Connection>()
  const run = Effect.runPromiseWith(context)
  const fork = Effect.runForkWith(context)
  let closed = false
  const isClosed = () => closed
  let closing: Promise<void> | undefined
  const close = () => {
    closed = true
    if (sessions.size === 0) { return Effect.void }
    closing ??= (async () => { await Promise.all([...sessions].map((session) => session.close())) })()
    const observed = closing
    const clearClosing = () => { if (closing === observed) { closing = undefined } }
    void observed.then(clearClosing, clearClosing)
    return Effect.tryPromise({ try: () => observed, catch: (error) => error instanceof HostError ? error : new HostError("connection-cleanup-failed") })
  }
  const port: Connections<AssetDelivery> = {
    close,
    open: (id, subject, send, display) => Effect.gen(function* () {
      if (isClosed()) { return yield* Effect.fail(new HostError("host-closed")) }
      const ordinaryDraftFields = yield* Effect.try({ try: () => snapshotDraftFields(display?.ordinaryDraftFields ?? []), catch: () => new HostError("bad-value") })
      const owner = display?.assets
      const receiveClaims = display?.claims
      if (receiveClaims !== undefined && (typeof receiveClaims !== "function" || owner === undefined)) return yield* Effect.fail(new HostError("bad-value"))
      const assets = owner === undefined ? undefined : Object.freeze({
        acquire: owner.acquire.bind(owner), sendFrame: owner.sendFrame.bind(owner), onRetired: owner.onRetired.bind(owner),
      })
      const by = Object.freeze({ ...subject })
      const area = yield* commands.area(id)
      if (isClosed()) { return yield* Effect.fail(new HostError("host-closed")) }
      const connectionId = newReference()
      let live = true
      const reviewAccess = { connection: connectionId, current: () => live }
      const signals: PageSignals = {
        questions: (listener) => questions.changes(id, listener), grants: (listener) => grants.changes(id, listener),
        choices: (listener) => choices.changes(id, listener), settings: (listener) => settings.observe(id, listener).pipe(Effect.asVoid),
      }
      const page = pagePort({ area, by, ordinaryDraftFields, reviewAccess, closeReviews: () => { live = false; area.closeReviews(connectionId) }, sources: sourceReferences(), settingsChanged: () => { settings.changed(id) },
        arrange: (place, value) => by.kind === "person" ? choices.save(id, by, place, value) : Effect.fail(new HostError("denied")),
      }, signals)
      let connection: Connection
      const inner = openSession(page, send, { newClaim: newReference, resourceUnavailable: error => error instanceof PluginFileUnavailable,
        fork: (work) => { fork(work.pipe(Effect.catchCause(() => Effect.logWarning("connection-cleanup-pending")))) }, run,
        refusal: refusalOf, failure: (code, retry = "later") => new HostError(code, undefined, code, retry), report: (code) => { fork(Effect.logWarning(code)) }, released: () => { sessions.delete(connection) } }, assets, receiveClaims !== undefined)
      connection = { receive: inner.receive, close: inner.close }
      sessions.add(connection)
      if (receiveClaims !== undefined) {
        const facet = inner.claims
        if (facet === undefined) return yield* Effect.fail(new HostError("bad-value"))
        const exposed = yield* Effect.exit(Effect.try({ try: () => { receiveClaims(facet) }, catch: () => new HostError("bad-value") }))
        if (Exit.isFailure(exposed)) {
          yield* Effect.tryPromise({ try: inner.close, catch: () => new HostError("connection-cleanup-pending") })
          return yield* Effect.fail(new HostError("bad-value"))
        }
      }
      return connection
    }),
  }
  return { port, close }
}
