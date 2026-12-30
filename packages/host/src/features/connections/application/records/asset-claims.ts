import type { PluginFile } from "@extension-foundation/core"
import type { AssetDelivery } from "../../domain/asset.ts"
import type { AssetRequest } from "../../domain/messages.ts"
import { checkedAssetFile, sameAssetFile, transferAsset, type Transfer } from "./asset-transfer.ts"
import type { Session } from "./connection.ts"

type Requested = Omit<AssetRequest, "kind" | "id">
type ClaimWriter = Pick<AssetDelivery, "sendFrame" | "onRetired">
interface Claim { readonly request: AssetRequest; readonly file: PluginFile }
interface Flight { readonly entry: { live: boolean }; readonly transfer: Transfer; readonly done: Promise<void>; readonly session: Session }

function isRequested(value: unknown): value is Requested {
  if (typeof value !== "object" || value === null) { return false }
  const candidate = value as Record<string, unknown>
  const from = candidate.from
  if (typeof from !== "object" || from === null) { return false }
  const reference = (from as Record<string, unknown>).reference
  return typeof reference === "string" && reference.length > 0 && reference.length <= 200 &&
    typeof candidate.view === "number" && Number.isSafeInteger(candidate.view) && candidate.view >= 0 &&
    (candidate.part === "web" || candidate.part === "style")
}

/** Translate owner failures at the connection boundary without exposing source details. */
function claimDelivery(owner: AssetDelivery, writer: ClaimWriter, session: Session): AssetDelivery {
  return { acquire: (size, maxFrame) => {
    let lease: ReturnType<AssetDelivery["acquire"]>
    try { lease = owner.acquire(size, maxFrame) } catch { throw new Error("asset-owner-failed") }
    if (lease === undefined) {return}
    const acquired = lease
    return { read: async (file, signal) => {
      try { return await acquired.read(file, signal) }
      catch (error) {
        if (session.execution.resourceUnavailable(error)) {throw error}
        // Deliberately redact adapter details at the claim boundary.
        // oxlint-disable-next-line eslint/preserve-caught-error
        throw new Error("asset-read-failed")
      }
    }, close: () => acquired.close() }
  }, sendFrame: async (text) => {
    try { await writer.sendFrame(text) } catch { throw new Error("asset-writer-failed") }
  }, onRetired: writer.onRetired.bind(writer) }
}

function claimIssuer(input: {
  readonly session: Session; readonly scoped: Session; readonly claims: Map<string, Claim>; readonly active: Map<string, Flight>
  readonly pending: Set<Promise<unknown>>; readonly isClosed: () => boolean
}) {
  const { session, scoped, claims, active, pending, isClosed } = input
  const fail = () => session.execution.failure("unavailable", "never")
  return (requestInput: Requested): Promise<{ readonly claim: string; readonly size: number; readonly fileDigest: string }> => {
    if (isClosed() || session.closed || session.assets === undefined) {return Promise.reject(fail())}
    if (claims.size + active.size + pending.size >= 32) {return Promise.reject(session.execution.failure("limited", "later"))}
    if (!isRequested(requestInput)) {return Promise.reject(fail())}
    const request: AssetRequest = { kind: "asset", id: 1, from: { reference: requestInput.from.reference }, view: requestInput.view, part: requestInput.part }
    const work = (async () => {
      const file = await checkedAssetFile(scoped, request)
      if (isClosed() || session.closed || !session.page.sourceCurrent(request.from.reference)) {throw fail()}
      const claim = session.execution.newClaim()
      if (claims.has(claim) || active.has(claim)) {throw fail()}
      const snapshot = { ...file }
      claims.set(claim, { request, file: snapshot })
      return Object.freeze({ claim, size: snapshot.size, fileDigest: snapshot.fileDigest })
    })()
    pending.add(work)
    void work.then(() => { pending.delete(work); return null }, () => { pending.delete(work); return null })
    return work
  }
}

function claimStopper(claims: Map<string, Claim>, active: Map<string, Flight>) {
  return (token: string): void => {
    claims.delete(token)
    const flight = active.get(token)
    if (flight !== undefined) { flight.entry.live = false; flight.transfer.abort.abort() }
  }
}

/** Connection-owned, private substreams; their ACK namespace is separate from renderer IDs. */
export function assetClaims(session: Session) {
  const scoped: Session = { ...session, page: { ...session.page, assetFile: (request) => session.page.claimFile(request) } }
  const claims = new Map<string, Claim>()
  const active = new Map<string, Flight>()
  const pending = new Set<Promise<unknown>>()
  let closed = false
  let cleanupFailed = false
  const fail = () => session.execution.failure("unavailable", "never")
  const issue = claimIssuer({ session, scoped, claims, active, pending, isClosed: () => closed })
  const consume = (token: string, writer: ClaimWriter): Promise<void> => {
    const owner = session.assets
    if (closed || session.closed || owner === undefined) {return Promise.reject(fail())}
    const claim = claims.get(token)
    if (claim === undefined) {return Promise.reject(fail())}
    claims.delete(token)
    let delivery: AssetDelivery
    try { delivery = claimDelivery(owner, writer, session) }
    catch { return Promise.reject(fail()) }
    const entry = { id: 1, live: true }
    const claimCurrent = () => !closed && !session.closed && entry.live
    const child: Session = { ...scoped, assets: delivery, active: new Map(), assetAcks: new Map() }
    const transfer: Transfer = { session: child, entry, request: claim.request, abort: new AbortController(), cleanupFailed: false }
    const done = (async () => {
      const file = await checkedAssetFile(scoped, claim.request)
      if (!claimCurrent() || !sameAssetFile(file, claim.file)) {throw fail()}
      try { await transferAsset(transfer, { expected: claim.file, normalizeSource: true }) }
      catch (error) {
        if (transfer.cleanupFailed) {
          // Deliberately redact cleanup details at the claim boundary.
          // oxlint-disable-next-line eslint/preserve-caught-error
          throw new Error("asset-cleanup-failed")
        }
        if (session.execution.resourceUnavailable(error)) {throw session.execution.failure("unavailable", "later")}
        throw error
      }
    })()
    const flight: Flight = { entry, transfer, done, session: child }
    active.set(token, flight)
    void done.then(() => { active.delete(token); return null }, () => { cleanupFailed ||= transfer.cleanupFailed; active.delete(token); return null })
    return done
  }
  const ack = (token: string, offset: number): void => {
    const waiting = active.get(token)?.session.assetAcks.get(1)
    if (waiting !== undefined) { if (waiting.armed && waiting.offset === offset) {waiting.accept();} else {waiting.reject()} }
  }
  const stop = claimStopper(claims, active)
  const revoke = (reference: string): void => {
    for (const [token, claim] of claims) {if (claim.request.from.reference === reference) { claims.delete(token) }}
    for (const [token, flight] of active) {if (flight.transfer.request.from.reference === reference) { stop(token) }}
  }
  const detach = session.page.onSourceRevoked(revoke)
  const close = async (): Promise<void> => {
    closed = true
    try { detach() } catch { cleanupFailed = true }
    claims.clear()
    const flights = [...active.values()]
    for (const token of active.keys()) {stop(token)}
    await Promise.allSettled([...pending, ...flights.map((flight) => flight.done)])
    if (cleanupFailed || flights.some((flight) => flight.transfer.cleanupFailed)) {throw new Error("asset-cleanup-failed")}
  }
  return { issue, consume, ack, stop, close }
}
