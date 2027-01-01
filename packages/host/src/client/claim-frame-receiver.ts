import { CallError } from "@extension-foundation/core/run"
import { assetReservation, AssetBudget, AssetReceiver } from "./assets.ts"
import { decode } from "./decode.ts"
import type { ClientDigest } from "./options.ts"

const bad = () => new CallError("bad-message", "never")

/** The caller separately owns and reserves every Response/realm copy after take. */
export function createClaimFrameReceiver(options: { readonly parserBytes: number; readonly crypto: ClientDigest; readonly expected: { readonly size: number; readonly fileDigest: string } }) {
  const { size, fileDigest } = options.expected
  const reservationBytes = assetReservation(size)
  if (!/^sha256:[0-9a-f]{64}$/u.test(fileDigest) || reservationBytes > options.parserBytes) {throw new CallError("bad-message", "never")}
  const budget = new AssetBudget(options.parserBytes, 1)
  const release = budget.acquire()
  const receiver = new AssetReceiver(budget, options.crypto)
  let closed = false, verified = false, failed = false
  let pending: Promise<{ readonly offset: number; readonly final: boolean }> | undefined
  let closing: Promise<void> | undefined
  const frame = (text: string): Promise<{ readonly offset: number; readonly final: boolean }> => {
    if (closed || failed) {return Promise.reject(bad())}
    if (verified || pending !== undefined) { failed = true; receiver.cancel(); return Promise.reject(bad()) }
    try {
      const message = decode(text)
      if (message.kind !== "asset-frame" || message.id !== 1 || message.total !== size || message.digest !== fileDigest) {throw bad()}
      const final = receiver.frame(message)
      if (!final) {return Promise.resolve({ offset: message.offset, final: false })}
      const work = receiver.verify().then(() => {
        if (closed) {throw bad()}
        verified = true
        return { offset: message.offset, final: true }
      })
      pending = work
      void work.then(() => { pending = undefined; return null }, () => { failed = true; pending = undefined; return null })
      return work
    } catch (error) { failed = true; return Promise.reject(error) }
  }
  const complete = (text: string): Uint8Array => {
    if (closed || failed) {throw bad()}
    if (!verified || pending !== undefined) { failed = true; receiver.cancel(); throw bad() }
    try {
      const message = decode(text)
      if (message.kind !== "asset-complete" || message.id !== 1) {throw bad()}
      const bytes = receiver.take()
      closed = true
      release()
      return bytes
    } catch (error) { failed = true; throw error }
  }
  const close = (): Promise<void> => {
    if (closing !== undefined) {return closing}
    if (closed) {return Promise.resolve()}
    closed = true
    receiver.cancel()
    closing = (async () => {
      if (pending !== undefined) {await pending.catch(() => {})}
      release()
    })()
    return closing
  }
  return Object.freeze({ reservationBytes, frame, complete, close })
}
