import type { PluginFile } from "@extension-foundation/core"
import type { AssetDelivery } from "../../domain/asset.ts"
import type { AssetRequest } from "../../domain/messages.ts"
import { checkedAssetFile, sameAssetFile, transferAsset, type Transfer } from "./asset-transfer.ts"
import type { Session } from "./connection.ts"

type Requested = Omit<AssetRequest, "kind" | "id">
type ClaimWriter = Pick<AssetDelivery, "sendFrame" | "onRetired">
interface Claim { readonly request: AssetRequest; readonly file: PluginFile }
interface Flight { readonly entry: { live: boolean }; readonly transfer: Transfer; readonly done: Promise<void>; readonly session: Session }

/** Connection-owned, private substreams; their ACK namespace is separate from renderer IDs. */
export function assetClaims(session: Session) {
  const scoped: Session = { ...session, page: { ...session.page, assetFile: (request) => session.page.claimFile(request) } }
  const claims = new Map<string, Claim>()
  const active = new Map<string, Flight>()
  const pending = new Set<Promise<unknown>>()
  let closed = false
  let cleanupFailed = false
  const fail = () => session.execution.failure("unavailable", "never")
  const track = <T>(work: Promise<T>): Promise<T> => {
    pending.add(work)
    void work.then(() => { pending.delete(work) }, () => { pending.delete(work) })
    return work
  }
  const issue = (input: Requested): Promise<{ readonly claim: string; readonly size: number; readonly fileDigest: string }> => {
    if (closed || session.closed || session.assets === undefined) {return Promise.reject(fail())}
    if (claims.size + active.size + pending.size >= 32) {return Promise.reject(session.execution.failure("limited", "later"))}
    if (typeof input !== "object" || input === null || typeof input.from !== "object" || input.from === null ||
        typeof input.from.reference !== "string" || input.from.reference.length === 0 || input.from.reference.length > 200 ||
        !Number.isSafeInteger(input.view) || input.view < 0 || (input.part !== "web" && input.part !== "style")) {return Promise.reject(fail())}
    const request: AssetRequest = { kind: "asset", id: 1, from: { reference: input.from.reference }, view: input.view, part: input.part }
    return track((async () => {
      const file = await checkedAssetFile(scoped, request)
      if (closed || session.closed || !session.page.sourceCurrent(request.from.reference)) {throw fail()}
      const claim = session.execution.newClaim()
      if (claims.has(claim) || active.has(claim)) {throw fail()}
      const snapshot = { ...file }
      claims.set(claim, { request, file: snapshot })
      return Object.freeze({ claim, size: snapshot.size, fileDigest: snapshot.fileDigest })
    })())
  }
  const consume = (token: string, writer: ClaimWriter): Promise<void> => {
    const owner = session.assets
    if (closed || session.closed || owner === undefined) {return Promise.reject(fail())}
    const claim = claims.get(token)
    if (claim === undefined) {return Promise.reject(fail())}
    claims.delete(token)
    let delivery: AssetDelivery
    try { delivery = { acquire: (size, maxFrame) => {
      let lease: ReturnType<AssetDelivery["acquire"]>
      try { lease = owner.acquire(size, maxFrame) } catch { throw new Error("asset-owner-failed") }
      if (lease === undefined) {return undefined}
      const acquired = lease
      return { read: async (file, signal) => {
        try { return await acquired.read(file, signal) }
        catch (error) { if (session.execution.resourceUnavailable(error)) {throw error;} throw new Error("asset-read-failed") }
      }, close: () => acquired.close() }
    }, sendFrame: async (text) => {
      try { await writer.sendFrame(text) } catch { throw new Error("asset-writer-failed") }
    }, onRetired: writer.onRetired.bind(writer) } }
    catch { return Promise.reject(fail()) }
    const entry = { id: 1, live: true }
    const child: Session = { ...scoped, assets: delivery, active: new Map(), assetAcks: new Map() }
    const transfer: Transfer = { session: child, entry, request: claim.request, abort: new AbortController(), cleanupFailed: false }
    const done = (async () => {
      const file = await checkedAssetFile(scoped, claim.request)
      if (closed || session.closed || !entry.live || !sameAssetFile(file, claim.file)) {throw fail()}
      try { await transferAsset(transfer, { expected: claim.file, normalizeSource: true }) }
      catch (error) {
        if (transfer.cleanupFailed) {throw new Error("asset-cleanup-failed")}
        if (session.execution.resourceUnavailable(error)) {throw session.execution.failure("unavailable", "later")}
        throw error
      }
    })()
    const flight: Flight = { entry, transfer, done, session: child }
    active.set(token, flight)
    void done.then(() => { active.delete(token) }, () => { cleanupFailed ||= transfer.cleanupFailed; active.delete(token) })
    return done
  }
  const ack = (token: string, offset: number): void => {
    const waiting = active.get(token)?.session.assetAcks.get(1)
    if (waiting !== undefined) { if (waiting.armed && waiting.offset === offset) {waiting.accept();} else {waiting.reject()} }
  }
  const stop = (token: string): void => {
    claims.delete(token)
    const flight = active.get(token)
    if (flight !== undefined) { flight.entry.live = false; flight.transfer.abort.abort() }
  }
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
