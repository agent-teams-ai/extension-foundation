import { Buffer } from "node:buffer"
import { Cause, Effect, Exit } from "effect"
import type { PluginFile } from "@extension-foundation/core"
import type { AssetDelivery } from "../../domain/asset.ts"
import { encodedSize, FRAME_LIMIT } from "../../domain/messages.ts"
import type { AssetRequest } from "../../domain/messages.ts"
import type { Active, Session } from "./connection.ts"

const chunkSize = 512 * 1024
export const sameAssetFile = (a: PluginFile, b: PluginFile): boolean => a.packageDigest === b.packageDigest && a.path === b.path
  && a.fileDigest === b.fileDigest && a.size === b.size
const unavailable = (session: Session) => session.execution.failure("unavailable", "later")

/** Keep expected source refusals typed at the trusted Promise boundary. */
export async function checkedAssetFile(session: Session, request: AssetRequest): Promise<PluginFile> {
  const exit = await session.execution.run(Effect.exit(session.page.assetFile(request)))
  if (Exit.isSuccess(exit)) {return exit.value}
  const refusal = session.execution.refusal(Cause.squash(exit.cause))
  throw session.execution.failure(refusal.code, refusal.retry)
}

/** One expected acknowledgement, registered before the frame is sent. */
function acknowledge(session: Session, id: number, offset: number, abort: AbortController): Promise<void> {
  return new Promise((resolve) => {
    const done = (): void => { session.assetAcks.delete(id); resolve() }
    // An invalid acknowledgement cancels delivery but cannot discharge custody.
    session.assetAcks.set(id, { offset, armed: false, accept: done, reject: () => { abort.abort() } })
  })
}

export interface Transfer {
  readonly session: Session; readonly entry: Pick<Active, "id" | "live">; readonly request: AssetRequest; readonly abort: AbortController
  cleanupFailed: boolean
}
interface FrameState { retired: boolean; wake?: () => void; pending?: Promise<void> }
const retired = (state: FrameState): boolean => state.retired
const unavailableNow = ({ session, entry, request, abort }: Transfer): boolean =>
  abort.signal.aborted || !entry.live || session.closed || !session.page.sourceCurrent(request.from.reference)

async function sendFrames(input: {
  readonly transfer: Transfer; readonly delivery: AssetDelivery; readonly state: FrameState
  readonly file: PluginFile; readonly bytes: Uint8Array; readonly current: () => Promise<PluginFile>
}): Promise<void> {
  const { transfer: { session, entry, abort, request }, delivery, state, file, bytes, current } = input
  for (let offset = 0; offset < bytes.length || (offset === 0 && bytes.length === 0); offset += chunkSize) {
    if (!sameAssetFile(file, await current())) {throw unavailable(session)}
    const end = Math.min(offset + chunkSize, bytes.length)
    const data = Buffer.from(bytes.buffer, bytes.byteOffset + offset, end - offset).toString("base64")
    const text = JSON.stringify({ kind: "asset-frame", id: entry.id, offset, total: bytes.length, digest: file.fileDigest, data })
    if (encodedSize(text) > FRAME_LIMIT) {throw session.execution.failure("too-large", "never")}
    const ack = acknowledge(session, entry.id, offset, abort).then(() => "ack" as const)
    const retirement = new Promise<"retired">((resolve) => { state.wake = () => { resolve("retired") }; if (state.retired) {state.wake()} })
    const disposition = Promise.race([ack, retirement])
    let dispatched = false
    const wasDispatched = () => dispatched
    state.pending = Promise.resolve().then(() => {
      if (abort.signal.aborted || state.retired || !session.page.sourceCurrent(request.from.reference)) {throw unavailable(session)}
      const waiting = session.assetAcks.get(entry.id)
      if (waiting === undefined) {throw unavailable(session)}
      waiting.armed = true
      dispatched = true
      return delivery.sendFrame(text)
    })
    try { await state.pending } catch (error) {
      if (wasDispatched()) {await disposition}
      else {session.assetAcks.delete(entry.id)}
      throw error
    }
    delete state.pending
    if (await disposition !== "ack") { session.assetAcks.delete(entry.id); throw unavailable(session) }
    delete state.wake
    if (abort.signal.aborted) {throw unavailable(session)}
    if (bytes.length === 0) {break}
  }
}

export async function transferAsset(transfer: Transfer, options: { readonly expected?: PluginFile; readonly normalizeSource?: true } = {}): Promise<void> {
  const { session, entry, request, abort } = transfer
  const delivery = session.assets
  if (delivery === undefined) {throw unavailable(session)}
  const current = async (): Promise<PluginFile> => {
    if (unavailableNow(transfer)) {throw unavailable(session)}
    const file = options.normalizeSource === true ? await checkedAssetFile(session, request) : await session.execution.run(session.page.assetFile(request))
    if (unavailableNow(transfer)) {throw unavailable(session)}
    return file
  }
  const file = await current()
  if (options.expected !== undefined && !sameAssetFile(file, options.expected)) {throw unavailable(session)}
  const lease = delivery.acquire(file.size, FRAME_LIMIT)
  if (lease === undefined) {throw session.execution.failure("limited", "later")}
  const state: FrameState = { retired: false }
  let unsubscribe: (() => void) | undefined
  let bytes: Uint8Array | undefined
  const finish = async (): Promise<void> => {
    abort.abort()
    if (state.pending !== undefined) {await state.pending.catch(() => {})}
    session.assetAcks.delete(entry.id)
    delete state.wake
    delete state.pending
    bytes = undefined
    try { unsubscribe?.() } catch { transfer.cleanupFailed = true }
    try { await lease.close() } catch (error) { transfer.cleanupFailed = true; throw error }
    if (transfer.cleanupFailed) {throw new Error("asset-cleanup-failed")}
  }
  try {
    try { unsubscribe = delivery.onRetired(() => { state.retired = true; state.wake?.() }) }
    catch (error) { transfer.cleanupFailed = true; throw error }
    if (state.retired || abort.signal.aborted) {throw unavailable(session)}
    bytes = await lease.read(file, abort.signal)
    if (bytes.length !== file.size || !sameAssetFile(file, await current())) {throw unavailable(session)}
    await sendFrames({ transfer, delivery, state, file, bytes, current })
    if (!sameAssetFile(file, await current()) || retired(state) || !session.page.sourceCurrent(request.from.reference)) {throw unavailable(session)}
    state.pending = delivery.sendFrame(JSON.stringify({ kind: "asset-complete", id: entry.id }))
    await state.pending
    delete state.pending
  } finally {
    await finish()
  }
}
