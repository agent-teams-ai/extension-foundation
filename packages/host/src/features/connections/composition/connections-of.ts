import type { AssetDelivery } from "../domain/asset.ts"
import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import { newReference } from "../adapters/reference.ts"
import { Effect, Exit, Fiber, Scope } from "effect"
import type { Context } from "effect"
import type { FactoryDependencies } from "@get-modular/assembly"
import type { Connections, Connection, ConnectionDisplayPolicy, OpeningOwner, ChildOpening } from "../contracts/connections.ts"
import type { ViewItem } from "../contracts/messages.ts"
import type { NestedInspection, ViewOpen } from "../../commands/contracts/view.ts"
import type { CommandFailure } from "../../commands/contracts/commands.ts"
import type { Subject } from "../../installations/contracts/subject.ts"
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
import { CallFailed } from "../../plugin-instance/contracts/errors.ts"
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
const noop = () => {}

/** Final inspection fence after the asynchronous Commands boundary. */
export const finishNestedInspection = (work: Effect.Effect<NestedInspection, CommandFailure>, connectionOpen: () => boolean) => Effect.gen(function* () {
  const result = yield* work
  if (!connectionOpen() || !result.parentCurrent() || result.items.some((item) => !item.sourceCurrent())) {return yield* Effect.fail(new HostError("unavailable"))}
  return result.items
})

function invalidOpening(fields: { place: unknown; contribution: unknown; target: unknown; onRevoked: unknown; signal: unknown }): boolean {
  return typeof fields.place !== "string" || typeof fields.contribution !== "string" || typeof fields.target !== "string"
    || typeof fields.onRevoked !== "function" || !(fields.signal instanceof AbortSignal)
}

function prepareOpening(requested: ViewOpen | undefined) {
  return Effect.gen(function* () {
    const place = requested?.place
    const contribution = requested?.contribution
    const target = requested?.target
    const signal = requested?.signal
    const onRevoked = requested?.onRevoked
    let liveInstance = true
    let connectionLive = true
    let detachAbort = noop
    const ownerCurrent = requested?.current
    const current = requested === undefined ? undefined : (() => {
      if (!liveInstance || !connectionLive || signal?.aborted === true) {return false}
      try { liveInstance = ownerCurrent?.call(requested) === true } catch { liveInstance = false }
      return liveInstance
    })
    const input = requested === undefined ? undefined : yield* Effect.try({
      try: () => freezeJson(JSON.parse(canonicalJson(requested.input)) as Json), catch: () => new HostError("bad-value"),
    })
    if (requested !== undefined && invalidOpening({ place, contribution, target, onRevoked, signal })) {return yield* Effect.fail(new HostError("bad-value"))}
    const opening = requested === undefined || current === undefined || input === undefined || place === undefined || contribution === undefined || target === undefined || signal === undefined || onRevoked === undefined ? undefined
      : { place, contribution, target, input, current, signal, onRevoked }
    return { opening, close: () => { connectionLive = false; detachAbort() }, setDetach: (detach: () => void) => { detachAbort = detach } }
  })
}

function prepareClaims(display: ConnectionDisplayPolicy<AssetDelivery> | undefined) {
  return Effect.gen(function* () {
    const owner = display?.assets
    const receiveClaims = display?.claims
    const requestedScope = display?.claimScope
    if ((receiveClaims === undefined) !== (requestedScope === undefined) ||
        (receiveClaims !== undefined && (typeof receiveClaims !== "function" || owner === undefined))) {return yield* Effect.fail(new HostError("bad-value"))}
    const claimScope = requestedScope === undefined ? undefined : yield* Effect.try({ try: () => snapshotClaimScope(requestedScope), catch: () => new HostError("bad-value") })
    const assets = owner === undefined ? undefined : Object.freeze({
      acquire: owner.acquire.bind(owner), sendFrame: owner.sendFrame.bind(owner), onRetired: owner.onRetired.bind(owner),
    })
    return { receiveClaims, claimScope, assets }
  })
}

interface OpenConnectionOptions {
  dependencies: FactoryDependencies<ConnectionsPorts, typeof connectionsDeclaration>
  context: Context.Context<never>
  settings: ReturnType<typeof settingsSignals>
  sessions: Set<Connection>
  isClosed: () => boolean
  id: string
  subject: Subject
  send: (text: string) => void
  display: ConnectionDisplayPolicy<AssetDelivery> | undefined
  owned: ((owner: OpeningOwner) => void) | undefined
}

function openConnection(options: OpenConnectionOptions) {
  const { dependencies, context, settings, sessions, isClosed, id, subject, send, display, owned } = options
  const commands = dependencies.commands
  const questions = dependencies.questions
  const grants = dependencies.grants
  const { "place-choices": choices } = dependencies
  const run = Effect.runPromiseWith(context)
  const fork = Effect.runForkWith(context)
  return Effect.gen(function* () {
      if (isClosed()) { return yield* Effect.fail(new HostError("host-closed")) }
      const view = yield* prepareOpening(display?.openInstance)
      const { opening } = view
      if (opening !== undefined && !opening.current()) {return yield* Effect.fail(new HostError("unavailable"))}
      const ordinaryDraftFields = yield* Effect.try({ try: () => snapshotDraftFields(display?.ordinaryDraftFields ?? []), catch: () => new HostError("bad-value") })
      const { receiveClaims, claimScope, assets } = yield* prepareClaims(display)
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
      const page = pagePort({ area, by, ordinaryDraftFields, reviewAccess, closeReviews: () => { live = false; view.close(); area.closeReviews(connectionId) }, sources: sourceReferences(selected === undefined || opening === undefined ? undefined : { selected, opening }), settingsChanged: () => { settings.changed(id) },
        arrange: (place, value) => by.kind === "person" ? choices.save(id, by, place, value) : Effect.fail(new HostError("denied")),
      }, signals, claimScope)
      let connection: Connection
      const inner = openSession(page, send, { newClaim: newReference, resourceUnavailable: error => error instanceof PluginFileUnavailable,
        fork: (work) => { fork(work.pipe(Effect.catchCause(() => Effect.logWarning("connection-cleanup-pending")))) }, run,
        refusal: refusalOf, failure: (code, retry = "later") => new HostError(code, undefined, code, retry), report: (code) => { fork(Effect.logWarning(code)) }, released: () => { sessions.delete(connection) } }, { ...(assets === undefined ? {} : { assets }), claimsEnabled: claimScope !== undefined })
      connection = { receive: inner.receive, close: inner.close }
      sessions.add(connection)
      if (owned !== undefined) {
        if (selected === undefined || opening === undefined) {
          yield* Effect.tryPromise({ try: inner.close, catch: () => new HostError("connection-cleanup-pending") })
          return yield* Effect.fail(new HostError("unavailable"))
        }
        let children = 0
        const owner: OpeningOwner = Object.freeze({
          connectionOpen: () => live && !isClosed(),
          inspectChildren: (place: string, input: Json) => Effect.gen(function* () {
            if (!live || isClosed()) {return yield* Effect.fail(new HostError("unavailable"))}
            const copy = yield* Effect.try({ try: () => freezeJson(JSON.parse(canonicalJson(input)) as Json), catch: () => new HostError("bad-value") })
            return yield* finishNestedInspection(area.nestedItems(selected.source, place, copy, by), () => live && !isClosed())
          }),
          openChild: (place: string, input: Json, contribution: string) => Effect.gen(function* () {
            if (!live || isClosed()) {return yield* Effect.fail(new HostError("unavailable"))}
            const copy = yield* Effect.try({ try: () => freezeJson(JSON.parse(canonicalJson(input)) as Json), catch: () => new HostError("bad-value") })
            const inspection = yield* area.nestedItems(selected.source, place, copy, by)
            if (!live || isClosed() || !inspection.parentCurrent() || inspection.items.some((item) => !item.sourceCurrent())) {return yield* Effect.fail(new HostError("unavailable"))}
            const matches = inspection.items.filter(({ item }) => item.contribution === contribution)
            const match = matches.at(0)
            if (matches.length !== 1 || match === undefined) {return yield* Effect.fail(new HostError("unavailable"))}
            return yield* Effect.acquireUseRelease(
              Effect.try({ try: () => {
                if (children >= 1000) {throw new HostError("limited")}
                const childScope = Scope.forkUnsafe(inner.scope)
                children += 1
                Effect.runSync(Scope.addFinalizer(childScope, Effect.sync(() => { children -= 1 })))
                return childScope
              }, catch: (error) => error instanceof HostError ? error : new HostError("unavailable") }),
              (childScope) => Effect.gen(function* () {
              let childLive = true
              const retired = new AbortController()
              const pending = new Set<Promise<void>>()
              yield* Scope.addFinalizer(childScope, Effect.promise(() => Promise.all(pending).then(() => {})))
              let cleanup: Promise<void> | undefined
              const close = () => {
                childLive = false
                retired.abort()
                cleanup ??= inner.closeOwned(childScope)
                return cleanup
              }
              const current = () => {
                if (!childLive) {return false}
                let accepted = false
                try { accepted = live && !isClosed() && inspection.parentCurrent() && match.sourceCurrent() } catch { accepted = false }
                if (!accepted) {void close().catch(() => {})}
                return accepted
              }
              // Existing connection signals fence this child immediately on parent or child retirement.
              const recheck = () => { current() }
              yield* Scope.provide(area.changes(recheck), childScope)
              yield* Scope.provide(grants.changes(id, recheck), childScope)
              // The projection and its reference remain in the trusted app owner, not page wire.
              const childSources = sourceReferences()
              const projected = childSources.project(place, [match.item]).at(0)
              if (projected === undefined) {return yield* Effect.fail(new HostError("unavailable"))}
              const { from: _from, ...description } = projected
              const presentation = freezeJson(JSON.parse(JSON.stringify(description)) as Json) as unknown as Omit<ViewItem, "from">
              yield* Scope.addFinalizer(childScope, Effect.sync(childSources.clear))
              const claims = inner.childClaims({ current, file: (view, part) => area.assetFile(match.item.source, view, part) })
              yield* Scope.addFinalizer(childScope, Effect.promise(claims.close))
              yield* Scope.addFinalizer(childScope, Effect.sync(() => { childLive = false; retired.abort() }))
              const child: ChildOpening = Object.freeze({
                presentation, input: match.input, signal: retired.signal, current, close, assets: Object.freeze({ issue: claims.issue, consume: claims.consume, ack: claims.ack, stop: claims.stop }),
                call: (target: string, value: Json, open: Parameters<ChildOpening["call"]>[2]) => Effect.gen(function* () {
                  if (!current()) {return yield* Effect.fail(new CallFailed({ code: "unavailable", retry: "later" }))}
                  const work = Effect.suspend(() => !current()
                    ? Effect.fail(new CallFailed({ code: "unavailable", retry: "later" }))
                    : area.callFrom(match.item.source, target, { input: value, open, instance: { target, input: match.input, current, observeSettlement: (settled) => { pending.add(settled); void settled.then(() => { pending.delete(settled) }) } } }, by))
                  const fiber = yield* Effect.forkIn(work, childScope)
                  const answer = yield* Fiber.join(fiber)
                  if (!current() || !answer.current()) {return yield* Effect.fail(new CallFailed({ code: "unavailable", retry: "later" }))}
                  return { value: answer.value, current: () => current() && answer.current() }
                }),
              })
              if (!current()) {return yield* Effect.fail(new HostError("unavailable"))}
              return child
              }),
              (childScope, exit) => Exit.isSuccess(exit) ? Effect.void : Effect.promise(() => inner.closeOwned(childScope)),
            )
          }),
        })
        const exposed = yield* Effect.exit(Effect.try({ try: () => owned(owner), catch: () => new HostError("bad-value") }))
        if (Exit.isFailure(exposed)) {
          yield* Effect.tryPromise({ try: inner.close, catch: () => new HostError("connection-cleanup-pending") })
          return yield* Effect.fail(new HostError("bad-value"))
        }
      }
      if (opening !== undefined) {
        const aborted = () => {
          try { opening.onRevoked() } catch { fork(Effect.logWarning("connection-revocation-notify-failed")) }
        }
        opening.signal.addEventListener("abort", aborted, { once: true })
        view.setDetach(() => { opening.signal.removeEventListener("abort", aborted) })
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
    })
}

export function connectionsOf(dependencies: FactoryDependencies<ConnectionsPorts, typeof connectionsDeclaration>, context: Context.Context<never>) {
  const settings = settingsSignals()
  const sessions = new Set<Connection>()
  const { close, isClosed } = connectionLifecycle(sessions)
  const port: Connections<AssetDelivery> = {
    close,
    open: ({ area: id, by: subject, send, display, owned }) => openConnection({ dependencies, context, settings, sessions, isClosed, id, subject, send, display, owned }),
  }
  return { port, close }
}
