import type { AssetDelivery } from "../domain/asset.ts"
import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import { newReference } from "../adapters/reference.ts"
import { Effect, Exit } from "effect"
import type { Context } from "effect"
import type { FactoryDependencies } from "@get-modular/assembly"
import type { Connections, Connection } from "../contracts/connections.ts"
import type { ConnectionsPorts } from "./connections.contracts.ts"
import type { ClaimScope } from "../contracts/claim.ts"
import type { connectionsDeclaration } from "./connections.declaration.ts"
import type { PageSignals } from "./page-port.ts"
import { pagePort } from "./page-port.ts"
import { sourceReferences } from "./sources.ts"
import { openSession } from "../application/records/open-session.ts"
import { refusalOf } from "./refusal.ts"
import { snapshotDraftFields } from "../domain/draft-policy.ts"
import { HostError } from "../../commands/contracts/host-error.ts"
import { PluginFileUnavailable } from "../../plugin-instance/contracts/files.ts"

const readField = (field: PropertyDescriptor | undefined): unknown => {
  if (field === undefined || field.enumerable !== true || !("value" in field)) {throw new TypeError("invalid claim scope")}
  return field.value
}

function freezeJson(value: Json): Json {
  if (value !== null && typeof value === "object") {
    for (const child of Object.values(value)) {freezeJson(child)}
    Object.freeze(value)
  }
  return value
}

/** Copy the trusted TEST cohort before connection acquisition can await. */
function snapshotClaimScope(input: unknown): ClaimScope {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {throw new TypeError("invalid claim scope")}
  const fields = Object.getOwnPropertyDescriptors(input)
  if (Object.getOwnPropertySymbols(input).length !== 0 || Object.keys(fields).toSorted().join(",") !== "contribution,packageDigest,part,view") {throw new TypeError("invalid claim scope")}
  const packageDigest = readField(fields.packageDigest), contribution = readField(fields.contribution), view = readField(fields.view), part = readField(fields.part)
  if (typeof packageDigest !== "string" || !/^sha256:[0-9a-f]{64}$/u.test(packageDigest) ||
      typeof contribution !== "string" || contribution.length === 0 || contribution.length > 200 ||
      typeof view !== "number" || !Number.isSafeInteger(view) || view < 0 || (part !== "web" && part !== "style")) {throw new TypeError("invalid claim scope")}
  return Object.freeze({ packageDigest, contribution, view, part })
}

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
function connectionLifecycle(sessions: Set<Connection>) {
  let closed = false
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
  return { close, isClosed: () => closed }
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
  const { close, isClosed } = connectionLifecycle(sessions)
  const port: Connections<AssetDelivery> = {
    close,
    open: (id, subject, send, display) => Effect.gen(function* () {
      if (isClosed()) { return yield* Effect.fail(new HostError("host-closed")) }
      // Snapshot the trusted app's input and permanently latch a revoked opening.
      const requested = display?.openInstance
      const place = requested?.place
      const contribution = requested?.contribution
      const target = requested?.target
      const signal = requested?.signal
      const onRevoked = requested?.onRevoked
      let liveInstance = true
      let connectionLive = true
      let detachAbort = () => {}
      const ownerCurrent = requested?.current
      const current = requested === undefined ? undefined : (() => {
        if (!liveInstance || !connectionLive || signal?.aborted === true) {return false}
        try { liveInstance = ownerCurrent?.call(requested) === true } catch { liveInstance = false }
        return liveInstance
      })
      const input = requested === undefined ? undefined : yield* Effect.try({
        try: () => freezeJson(JSON.parse(canonicalJson(requested.input)) as Json), catch: () => new HostError("bad-value"),
      })
      if (requested !== undefined && (typeof place !== "string" || typeof contribution !== "string" || typeof target !== "string" || typeof onRevoked !== "function" || !(signal instanceof AbortSignal))) {return yield* Effect.fail(new HostError("bad-value"))}
      const opening = requested === undefined || current === undefined || input === undefined || place === undefined || contribution === undefined || target === undefined || signal === undefined || onRevoked === undefined ? undefined
        : { place, contribution, target, input, current, signal, onRevoked }
      if (opening !== undefined && !opening.current()) {return yield* Effect.fail(new HostError("unavailable"))}
      const ordinaryDraftFields = yield* Effect.try({ try: () => snapshotDraftFields(display?.ordinaryDraftFields ?? []), catch: () => new HostError("bad-value") })
      const owner = display?.assets
      const receiveClaims = display?.claims
      const requestedScope = display?.claimScope
      if ((receiveClaims === undefined) !== (requestedScope === undefined) ||
          (receiveClaims !== undefined && (typeof receiveClaims !== "function" || owner === undefined))) {return yield* Effect.fail(new HostError("bad-value"))}
      const claimScope = requestedScope === undefined ? undefined : yield* Effect.try({ try: () => snapshotClaimScope(requestedScope), catch: () => new HostError("bad-value") })
      const assets = owner === undefined ? undefined : Object.freeze({
        acquire: owner.acquire.bind(owner), sendFrame: owner.sendFrame.bind(owner), onRetired: owner.onRetired.bind(owner),
      })
      const by = Object.freeze({ ...subject })
      const area = yield* commands.area(id)
      if (isClosed()) { return yield* Effect.fail(new HostError("host-closed")) }
      const selected = opening === undefined ? undefined : yield* area.openView(opening, by)
      if (opening !== undefined && !opening.current()) {return yield* Effect.fail(new HostError("unavailable"))}
      const connectionId = newReference()
      let live = true
      const reviewAccess = { connection: connectionId, current: () => live }
      const signals: PageSignals = {
        questions: (listener) => questions.changes(id, listener), grants: (listener) => grants.changes(id, listener),
        choices: (listener) => choices.changes(id, listener), settings: (listener) => settings.observe(id, listener).pipe(Effect.asVoid),
      }
      const page = pagePort({ area, by, ordinaryDraftFields, reviewAccess, closeReviews: () => { live = false; connectionLive = false; detachAbort(); area.closeReviews(connectionId) }, sources: sourceReferences(selected === undefined || opening === undefined ? undefined : { selected, opening }), settingsChanged: () => { settings.changed(id) },
        arrange: (place, value) => by.kind === "person" ? choices.save(id, by, place, value) : Effect.fail(new HostError("denied")),
      }, signals, claimScope)
      let connection: Connection
      const inner = openSession(page, send, { newClaim: newReference, resourceUnavailable: error => error instanceof PluginFileUnavailable,
        fork: (work) => { fork(work.pipe(Effect.catchCause(() => Effect.logWarning("connection-cleanup-pending")))) }, run,
        refusal: refusalOf, failure: (code, retry = "later") => new HostError(code, undefined, code, retry), report: (code) => { fork(Effect.logWarning(code)) }, released: () => { sessions.delete(connection) } }, { ...(assets === undefined ? {} : { assets }), claimsEnabled: claimScope !== undefined })
      connection = { receive: inner.receive, close: inner.close }
      sessions.add(connection)
      if (opening !== undefined) {
        const aborted = () => {
          try { opening.onRevoked() } catch { fork(Effect.logWarning("connection-revocation-notify-failed")) }
          void connection.close().catch(() => { fork(Effect.logWarning("connection-cleanup-pending")) })
        }
        opening.signal.addEventListener("abort", aborted, { once: true })
        detachAbort = () => { opening.signal.removeEventListener("abort", aborted) }
        if (!opening.current()) {
          yield* Effect.tryPromise({ try: connection.close, catch: () => new HostError("connection-cleanup-pending") })
          return yield* Effect.fail(new HostError("unavailable"))
        }
      }
      if (receiveClaims !== undefined) {
        const facet = inner.claims
        if (facet === undefined) {return yield* Effect.fail(new HostError("bad-value"))}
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
