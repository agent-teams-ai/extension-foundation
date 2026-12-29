import { Buffer } from "node:buffer"
import { Cause, Effect, Scope } from "effect"
import { HostError } from "../../../commands/contracts/host-error.ts"
import type { AssetDelivery } from "../../../commands/contracts/connection.ts"
import type { PluginFile } from "../../../plugin-instance/contracts/files.ts"
import { encodedSize, FRAME_LIMIT } from "../../domain/messages.ts"
import type { AssetRequest } from "../../domain/messages.ts"
import type { Active, Session } from "../records/connection.ts"

const chunkSize = 512 * 1024
const sameFile = (a: PluginFile, b: PluginFile): boolean => a.packageDigest === b.packageDigest && a.path === b.path
  && a.fileDigest === b.fileDigest && a.size === b.size
const unavailable = () => new HostError("unavailable", undefined, "unavailable", "later")

/** One expected acknowledgement, registered before the frame is sent. */
function acknowledge(session: Session, id: number, offset: number, abort: AbortController): Promise<void> {
  return new Promise((resolve) => {
    const done = (): void => { session.assetAcks.delete(id); resolve() }
    // An invalid acknowledgement cancels delivery but cannot discharge custody.
    session.assetAcks.set(id, { offset, armed: false, accept: done, reject: () => abort.abort() })
  })
}

interface Transfer {
  readonly session: Session; readonly entry: Active; readonly request: AssetRequest; readonly abort: AbortController
  cleanupFailed: boolean
}
interface FrameState { retired: boolean; wake?: () => void; pending?: Promise<void> }

async function sendFrames(input: {
  readonly transfer: Transfer; readonly delivery: AssetDelivery; readonly state: FrameState
  readonly file: PluginFile; readonly bytes: Uint8Array; readonly current: () => Promise<PluginFile>
}): Promise<void> {
  const { transfer: { session, entry, abort }, delivery, state, file, bytes, current } = input
  for (let offset = 0; offset < bytes.length || (offset === 0 && bytes.length === 0); offset += chunkSize) {
    if (!sameFile(file, await current())) throw unavailable()
    const end = Math.min(offset + chunkSize, bytes.length)
    const data = Buffer.from(bytes.buffer, bytes.byteOffset + offset, end - offset).toString("base64")
    const text = JSON.stringify({ kind: "asset-frame", id: entry.id, offset, total: bytes.length, digest: file.fileDigest, data })
    if (encodedSize(text) > FRAME_LIMIT) throw new HostError("too-large")
    const ack = acknowledge(session, entry.id, offset, abort).then(() => "ack" as const)
    const retired = new Promise<"retired">((resolve) => { state.wake = () => resolve("retired"); if (state.retired) state.wake() })
    const disposition = Promise.race([ack, retired])
    let dispatched = false
    state.pending = Promise.resolve().then(() => {
      if (abort.signal.aborted || state.retired) throw unavailable()
      const waiting = session.assetAcks.get(entry.id)
      if (waiting === undefined) throw unavailable()
      waiting.armed = true
      dispatched = true
      return delivery.sendFrame(text)
    })
    try { await state.pending } catch (error) {
      if (dispatched) await disposition
      else session.assetAcks.delete(entry.id)
      throw error
    }
    delete state.pending
    if (await disposition !== "ack") { session.assetAcks.delete(entry.id); throw unavailable() }
    delete state.wake
    if (abort.signal.aborted) throw unavailable()
    if (bytes.length === 0) break
  }
}

async function transferAsset(transfer: Transfer): Promise<void> {
  const { session, entry, request, abort } = transfer
  const delivery = session.assets
  if (delivery === undefined) throw unavailable()
  const current = async (): Promise<PluginFile> => {
    if (abort.signal.aborted || !entry.live || session.closed) throw unavailable()
    const file = await session.execution.run(session.page.assetFile(request))
    if (abort.signal.aborted || !entry.live || session.closed) throw unavailable()
    return file
  }
  const file = await current()
  const lease = delivery.acquire(file.size, FRAME_LIMIT)
  if (lease === undefined) throw new HostError("limited", undefined, "limited", "later")
  const state: FrameState = { retired: false }
  let unsubscribe: (() => void) | undefined
  let bytes: Uint8Array | undefined
  try {
    try { unsubscribe = delivery.onRetired(() => { state.retired = true; state.wake?.() }) }
    catch (error) { transfer.cleanupFailed = true; throw error }
    if (state.retired || abort.signal.aborted) throw unavailable()
    bytes = await lease.read(file, abort.signal)
    if (bytes.length !== file.size || !sameFile(file, await current())) throw unavailable()
    await sendFrames({ transfer, delivery, state, file, bytes, current })
    if (!sameFile(file, await current()) || state.retired) throw unavailable()
    state.pending = delivery.sendFrame(JSON.stringify({ kind: "asset-complete", id: entry.id }))
    await state.pending
    delete state.pending
  } finally {
    abort.abort()
    if (state.pending !== undefined) await state.pending.catch(() => {})
    session.assetAcks.delete(entry.id)
    delete state.wake
    delete state.pending
    bytes = undefined
    try { unsubscribe?.() } catch { transfer.cleanupFailed = true }
    try { await lease.close() } catch (error) { transfer.cleanupFailed = true; throw error }
    if (transfer.cleanupFailed) throw new Error("asset-cleanup-failed")
  }
}

/** Host's request scope retains the lease until native work and outbound writes settle. */
export function serveAsset(session: Session, entry: Active, request: AssetRequest): Effect.Effect<void> {
  return Effect.gen(function* () {
    const transfer: Transfer = { session, entry, request, abort: new AbortController(), cleanupFailed: false }
    let flight: Promise<void> = Promise.resolve()
    yield* Effect.addFinalizer(() => Effect.promise(async () => {
      transfer.abort.abort()
      await flight.catch(() => {})
      if (transfer.cleanupFailed) throw new Error("asset-cleanup-failed")
    }))
    flight = transferAsset(transfer)
    const exit = yield* Effect.exit(Effect.tryPromise({ try: () => flight, catch: (error) => error }))
    if (!entry.live || session.closed) return
    if (exit._tag === "Success") { entry.terminal = true; session.finish(entry) }
    else session.refuse(entry, session.execution.refusal(Cause.squash(exit.cause)))
  }).pipe(Effect.provideService(Scope.Scope, entry.scope))
}
