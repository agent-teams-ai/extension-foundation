import { CallError } from "@extension-foundation/core/run"
import type { Json } from "@extension-foundation/core"
import { HostError } from "../features/commands/contracts/host-error.ts"
import type { AssetRequest, ClientMessage, ServerMessage, Topic } from "../features/connections/contracts/messages.ts"
import type { Transport } from "./contracts.ts"
import { decode } from "./decode.ts"
import { AssetBudget, AssetTransfer } from "./assets.ts"
import type { ClientDigest, ClientTimer } from "./options.ts"

// The Promise executor replaces this before ask exposes its cancellation closure.
const ignoreRejection = (): void => {}

type Reply = Extract<ServerMessage, { readonly id: number }>
export interface AssetFlight { readonly promise: Promise<Uint8Array>; readonly cancel: () => void }
const unavailableAsset = (): AssetFlight => ({ promise: Promise.reject(new CallError("unavailable", "never")), cancel: () => {} })
export interface Flight { readonly promise: Promise<Json>; readonly cancel: () => void }
export interface ConnectionEvents {
  readonly ready: () => void
  readonly lost: () => void
  readonly status: (status: "connecting" | "open" | "refused-format" | "closed") => void
  readonly cleanup?: (failure: CallError) => void
}
interface Pending { readonly receive: (reply: Reply) => void; readonly lost: () => void }
interface ConnectionOptions { readonly transport: Transport; readonly timer: ClientTimer; readonly events: ConnectionEvents }

/** One incarnation owns its ID sequence. Nothing queued here is replayed after a loss. */
export class ClientConnection {
  private socket: ReturnType<Transport["open"]> | undefined
  private incarnation = 0
  private next = 0
  private failures = 0
  private opened = false
  private ended = false
  private retry: (() => void) | undefined
  private readonly pending = new Map<number, Pending>()
  private retained: ReturnType<Transport["open"]> | undefined
  private cleanupFailure: CallError | undefined
  private readonly options: ConnectionOptions
  constructor(options: ConnectionOptions) { this.options = options }

  // External transport callbacks may revoke this incarnation before open returns.
  private readonly current = (incarnation: number): boolean => incarnation === this.incarnation && !this.ended

  readonly start = (): void => {
    if (this.ended || this.socket !== undefined) { return }
    const incarnation = ++this.incarnation
    this.next = 0
    try {
      const socket = this.options.transport.open({
        message: text => { if (this.current(incarnation)) { this.message(text) } },
        closed: () => { if (this.current(incarnation)) { this.lost() } },
      })
      if (!this.current(incarnation)) {
        if (!this.closeSocket(socket)) { this.end("closed") }
        return
      }
      this.socket = socket
      this.send({ kind: "hello", format: 1 })
    } catch { if (this.current(incarnation)) { this.lost() } }
  }

  private readonly message = (text: string): void => {
    let message: ServerMessage
    try { message = decode(text) } catch { this.end("closed"); return }
    if (message.kind === "refused-format") { this.end("refused-format"); return }
    if (message.kind === "ready") {
      if (this.opened) { this.lost(); return }
      this.opened = true
      this.failures = 0
      this.options.events.status("open")
      this.options.events.ready()
      return
    }
    if (!this.opened) { this.lost(); return }
    if (message.id === 0) { this.end("closed"); return }
    this.pending.get(message.id)?.receive(message)
  }

  private readonly send = (message: ClientMessage): boolean => {
    if (this.socket === undefined) { return false }
    // Local encoding failures have not reached the transport and do not invalidate other flights.
    const text = JSON.stringify(message)
    if (new TextEncoder().encode(text).byteLength > 1_048_576) { throw new CallError("too-large", "never") }
    try {
      this.socket.send(text)
      return true
    } catch {
      // A transport may throw any error class, including CallError. Its outcome is unknown.
      this.lost()
      return false
    }
  }

  private readonly lost = (): void => {
    ++this.incarnation
    const socket = this.socket
    this.socket = undefined
    this.opened = false
    for (const handler of this.pending.values()) { handler.lost() }
    this.pending.clear()
    this.options.events.lost()
    this.options.events.status("connecting")
    if (!this.closeSocket(socket)) { this.end("closed"); return }
    const incarnation = this.incarnation
    const delay = [1000, 2000, 5000, 10000].at(this.failures++) ?? 30000
    this.retry?.()
    this.retry = this.options.timer.after(delay, () => {
      this.retry = undefined
      if (!this.ended && incarnation === this.incarnation) { this.start() }
    })
  }

  readonly watch = (topic: Topic, receive: (reply: Reply) => void): (() => void) => {
    if (!this.opened || this.ended) { return () => {} }
    if (this.next >= Number.MAX_SAFE_INTEGER) { throw new CallError("unavailable", "never") }
    const id = ++this.next
    const incarnation = this.incarnation
    this.pending.set(id, { receive: reply => {
      if (reply.kind === "refused") { this.pending.delete(id) }
      receive(reply)
    }, lost: () => {} })
    try { this.send({ kind: "watch", id, topic }) } catch (error) { this.pending.delete(id); throw error }
    return () => {
      if (incarnation !== this.incarnation || !this.pending.delete(id)) { return }
      this.send({ kind: "stop", id })
    }
  }

  readonly ask = (command: string, args: object, call: boolean): Flight => {
    const unavailable = () => call ? new CallError("unavailable", "later") : new HostError("unavailable", undefined, "unavailable", "later")
    if (!this.opened || this.ended) { return { promise: Promise.reject(unavailable()), cancel: () => {} } }
    if (this.next >= Number.MAX_SAFE_INTEGER) {return { promise: Promise.reject(unavailable()), cancel: () => {} }}
    const id = ++this.next
    const incarnation = this.incarnation
    let rejectFlight: (error: unknown) => void = ignoreRejection
    const promise = new Promise<Json>((resolve, reject) => {
      rejectFlight = reject
      this.pending.set(id, {
        receive: reply => {
          if (reply.kind === "value") { return }
          this.pending.delete(id)
          if (reply.kind === "answer") { resolve(reply.value) }
          else if (reply.kind === "refused") { reject(call ? new CallError(reply.code, reply.retry, reply.detail) : new HostError(reply.code, reply.detail, reply.code, reply.retry)) }
          else { reject(new CallError("bad-message", "never")) }
        },
        lost: () => { reject(new CallError("failed", "never", { reason: "connection" })) },
      })
      // PageCommands is the closed caller of this wire adapter; no generic public dispatch escapes.
      try { this.sendAsk({ kind: "ask", id, command, args }) } catch (error) {
        this.pending.delete(id)
        reject(!call && error instanceof CallError ? new HostError(error.code, error.detail, error.code, error.retry) : error)
      }
    })
    return { promise, cancel: () => {
      if (incarnation !== this.incarnation || !this.pending.has(id)) { return }
      // Keep this flight in custody until send settles: a send failure rejects every pending flight.
      try {
        const sent = this.send({ kind: "stop", id })
        if (this.pending.delete(id)) { rejectFlight(sent ? new CallError("cancelled", "later") : new CallError("failed", "never", { reason: "connection" })) }
      } catch (error) {
        if (this.pending.delete(id)) { rejectFlight(error) }
      }
    } }
  }

  readonly asset = (request: Omit<AssetRequest, "kind" | "id">, budget: AssetBudget,
    crypto: ClientDigest, current: () => boolean): AssetFlight => {
    if (!this.opened || this.ended || this.next >= Number.MAX_SAFE_INTEGER || !current()) {return unavailableAsset()}
    const id = this.next + 1, incarnation = this.incarnation
    let transfer: AssetTransfer
    try {
      transfer = new AssetTransfer(budget, crypto, {
        id, current, live: () => this.current(incarnation) && this.pending.has(id),
        send: this.send, remove: () => { if (this.current(incarnation)) {this.pending.delete(id)} },
      })
    } catch (error) { return { promise: Promise.reject(error), cancel: () => {} } }
    this.next = id
    this.pending.set(id, { receive: transfer.receive, lost: transfer.lost })
    transfer.start(request)
    return { promise: transfer.promise, cancel: () => { transfer.cancel() } }
  }

  private readonly sendAsk = (message: object): void => {
    // Serialization is kept here so runtime command names are never resolved as object members.
    this.send(message as ClientMessage)
  }

  private readonly end = (status: "closed" | "refused-format"): void => {
    if (this.ended) { return }
    this.ended = true
    this.retry?.()
    this.retry = undefined
    ++this.incarnation
    for (const handler of this.pending.values()) { handler.lost() }
    this.pending.clear()
    this.options.events.lost()
    this.options.events.status(status)
    const socket = this.socket
    this.socket = undefined
    this.opened = false
    this.closeSocket(socket)
  }
  private readonly closeSocket = (socket: ReturnType<Transport["open"]> | undefined): boolean => {
    if (socket === undefined) { return true }
    try { socket.close(); return true }
    catch {
      this.retained = socket
      this.cleanupFailure = new CallError("transport-close-failed", "never")
      this.options.events.cleanup?.(this.cleanupFailure)
      return false
    }
  }
  /** Called by this client's native resource owner, never by a second retry scheduler. */
  readonly release = (): void => {
    const socket = this.retained
    if (socket === undefined) { return }
    if (!this.closeSocket(socket)) { throw this.cleanupFailure ?? new CallError("transport-close-failed", "never") }
    this.retained = undefined
    this.cleanupFailure = undefined
  }
  readonly close = (): void => { this.end("closed") }
}
