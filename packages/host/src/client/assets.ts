import { CallError } from "@extension-foundation/core/run"
import type { AssetFrame, AssetRequest as WireAssetRequest, ClientMessage, ServerMessage } from "../features/connections/contracts/messages.ts"
import type { ClientDigest } from "./options.ts"

const maximum = 5 * 1024 * 1024
// Incoming UTF-16 text and its UTF-8 size check, two base64 strings, decoded string and a bounded numeric conversion chunk.
const frameReserve = 9 * 1_048_576 + 2 * 786_432 + 10 * 8192
const validDigest = /^sha256:[0-9a-f]{64}$/u
const validBase64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u

/** Same bounded parser allowance used by the frame and verified payload owner. */
export function assetReservation(size: number): number {
  if (!Number.isSafeInteger(size) || size < 0 || size > maximum) {throw new CallError("bad-message", "never")}
  return frameReserve + size * 2 + 32
}

/** Page owner supplies both aggregate bytes and concurrent control-slot bounds. */
export class AssetBudget {
  private held = 0
  private active = 0
  private readonly limit: number
  private readonly slots: number
  constructor(limit: number, slots: number) {
    this.limit = limit
    this.slots = slots
    if (!Number.isSafeInteger(limit) || limit < 0 || !Number.isSafeInteger(slots) || slots < 1) {throw new RangeError("invalid asset budget")}
  }
  reserve(bytes: number): () => void {
    if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > this.limit - this.held) {throw new CallError("too-large", "never")}
    this.held += bytes
    let released = false
    return () => { if (!released) { released = true; this.held -= bytes } }
  }
  acquire(): () => void {
    if (this.active >= this.slots) {throw new CallError("unavailable", "later")}
    const release = this.reserve(frameReserve)
    this.active++
    let released = false
    return () => { if (!released) { released = true; this.active--; release() } }
  }
}

/** One admitted transfer; frame capacity belongs to its control slot. */
export class AssetReceiver {
  private buffer: Uint8Array<ArrayBuffer> | undefined
  private digest: string | undefined
  private total: number | undefined
  private offset = 0
  private verifying = false
  private verified = false
  private cancelled = false
  private release: (() => void) | undefined
  private readonly budget: AssetBudget
  private readonly crypto: ClientDigest
  constructor(budget: AssetBudget, crypto: ClientDigest) {
    this.budget = budget
    this.crypto = crypto
  }

  frame(frame: AssetFrame, discard = false): boolean {
    const { decoded, length } = this.decodeFrame(frame)
    if (this.total === undefined) {
      if (!discard && !this.cancelled) {
        // Count the owned array, the native digest snapshot and its result.
        this.release = this.budget.reserve(frame.total * 2 + 32)
        this.buffer = new Uint8Array(frame.total)
      }
      this.total = frame.total
      this.digest = frame.digest
    }
    if (!discard && !this.cancelled && this.buffer !== undefined) {
      for (let start = 0; start < length; start += 8192) {
        const chunk = decoded.slice(start, start + 8192)
        this.buffer.set(Array.from(chunk, char => char.charCodeAt(0)), frame.offset + start)
      }
    }
    this.offset += length
    return this.offset === this.total
  }

  private decodeFrame(frame: AssetFrame): { readonly decoded: string; readonly length: number } {
    if (this.verifying || this.verified || frame.offset !== this.offset || frame.total > maximum
      || !validDigest.test(frame.digest) || !validBase64.test(frame.data)) {throw new CallError("bad-message", "never")}
    if (this.total !== undefined && (frame.total !== this.total || frame.digest !== this.digest)) {throw new CallError("bad-message", "never")}
    const padding = frame.data.endsWith("==") ? 2 : frame.data.endsWith("=") ? 1 : 0
    const length = frame.data.length / 4 * 3 - padding
    if (!Number.isSafeInteger(length) || length > frame.total - frame.offset
      || (length === 0 && (frame.total !== 0 || this.total !== undefined))) {throw new CallError("bad-message", "never")}
    const decoded = atob(frame.data)
    if (decoded.length !== length || btoa(decoded) !== frame.data) {throw new CallError("bad-message", "never")}
    return { decoded, length }
  }

  private isCancelled(): boolean { return this.cancelled }

  async verify(): Promise<void> {
    if (this.cancelled || this.verifying || this.verified || this.buffer === undefined || this.offset !== this.total) {throw new CallError("bad-message", "never")}
    this.verifying = true
    try {
      const bytes = new Uint8Array(await this.crypto.digest("SHA-256", this.buffer))
      const actual = `sha256:${Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("")}`
      if (this.isCancelled() || actual !== this.digest) {throw new CallError("bad-message", "never")}
      this.verified = true
    } finally {
      this.verifying = false
      if (this.isCancelled() || !this.verified) {this.dispose()}
    }
  }
  take(): Uint8Array {
    if (this.cancelled || !this.verified || this.buffer === undefined) {throw new CallError("bad-message", "never")}
    // The verified buffer moves to the page owner; it must account for subsequent retention.
    const bytes = this.buffer
    this.dispose()
    return bytes
  }
  cancel(): void { this.cancelled = true; if (!this.verifying) {this.dispose()} }
  private dispose(): void { this.buffer = undefined; this.release?.(); this.release = undefined }
}

type AssetReply = Extract<ServerMessage, { readonly id: number }>
type AssetRequest = Omit<WireAssetRequest, "kind" | "id">
interface AssetChannel {
  readonly id: number
  readonly current: () => boolean
  readonly live: () => boolean
  readonly send: (message: ClientMessage) => boolean
  readonly remove: () => void
}

/** The pending connection slot retains control until a terminal response or retirement. */
export class AssetTransfer {
  readonly promise: Promise<Uint8Array>
  private readonly receiver: AssetReceiver
  private readonly release: () => void
  private resolve: (bytes: Uint8Array) => void = () => {}
  private reject: (error: unknown) => void = () => {}
  private cancelled = false
  private terminal = false
  private verifying = false
  private settled = false
  private ackOffset: number | undefined
  private readonly channel: AssetChannel
  constructor(budget: AssetBudget, crypto: ClientDigest, channel: AssetChannel) {
    this.channel = channel
    this.release = budget.acquire()
    this.receiver = new AssetReceiver(budget, crypto)
    this.promise = new Promise((resolve, reject) => { this.resolve = resolve; this.reject = reject })
  }
  start(request: AssetRequest): void {
    try { this.channel.send({ kind: "asset", id: this.channel.id, ...request }) }
    catch (error) { this.rejectOnce(error); this.finish() }
  }
  readonly receive = (reply: AssetReply): void => {
    if (reply.kind === "asset-aborted") { this.rejectOnce(new CallError("cancelled", "later")); this.finish(); return }
    if (reply.kind === "refused") {
      this.rejectOnce(new CallError(reply.code, reply.retry, reply.detail)); this.finish(); return
    }
    // A terminal message may already be in transit when stop is sent.
    if (reply.kind === "asset-complete" && this.cancelled) { this.finish(); return }
    if (!this.channel.current() && !this.cancelled) {this.cancel(new CallError("unavailable", "never"))}
    if (reply.kind === "asset-frame") { this.receiveFrame(reply); return }
    if (reply.kind === "asset-complete" && !this.cancelled && !this.verifying && this.channel.current()) {
      try { const bytes = this.receiver.take(); this.settled = true; this.finish(); this.resolve(bytes) }
      catch (error) { this.cancel(error) }
      return
    }
    if (!this.cancelled) {this.cancel(new CallError("bad-message", "never"))}
  }
  private receiveFrame(reply: AssetFrame): void {
    try {
      let last: boolean
      try { last = this.receiver.frame(reply, this.cancelled) }
      catch (error) {
        if (error instanceof CallError && error.code === "too-large") {
          this.cancel(error); last = this.receiver.frame(reply, true)
        } else { throw error }
      }
      this.ackOffset = reply.offset
      if (this.cancelled || !last) { this.acknowledge(); return }
      this.verifying = true
      void this.receiver.verify().then(() => {
        this.verifying = false
        if (this.terminal) { this.release(); return null }
        if (!this.channel.current() && !this.cancelled) {this.cancel(new CallError("unavailable", "never"))}
        this.acknowledge()
        return null
      }, (error: unknown) => {
        this.verifying = false
        if (this.terminal) {this.release()}
        else {this.cancel(error)}
        return null
      })
    } catch (error) { this.cancel(error) }
  }
  readonly cancel = (error: unknown = new CallError("cancelled", "later")): void => {
    if (this.cancelled || this.terminal) {return}
    this.cancelled = true; this.rejectOnce(error); this.receiver.cancel()
    if (this.channel.live()) { this.channel.send({ kind: "stop", id: this.channel.id }); this.acknowledge() }
  }
  readonly lost = (): void => { this.rejectOnce(new CallError("failed", "never", { reason: "connection" })); this.finish() }
  private rejectOnce(error: unknown): void { if (!this.settled) { this.settled = true; this.reject(error) } }
  private acknowledge(): void {
    if (this.ackOffset === undefined || !this.channel.live()) {return}
    const offset = this.ackOffset; this.ackOffset = undefined
    this.channel.send({ kind: "asset-ack", id: this.channel.id, offset })
  }
  private finish(): void {
    if (this.terminal) {return}
    this.terminal = true; this.channel.remove(); this.receiver.cancel()
    if (!this.verifying) {this.release()}
  }
}
