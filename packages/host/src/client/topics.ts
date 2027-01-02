import { CallError, canonicalJson } from "@extension-foundation/core/run"
import type { Json } from "@extension-foundation/core"
import type { Topic } from "../features/connections/contracts/messages.ts"
import type { ClientConnection } from "./connection.ts"
import type { Live } from "./contracts.ts"
import type { ClientTimer } from "./options.ts"
import type { Projection, Projections } from "./projection.ts"

export interface TopicLive<T> { readonly live: Live<T>; readonly close: () => void }
interface TopicOptions<T> {
  readonly refusedValue?: () => T
  readonly topic: Topic; readonly immediate: boolean; readonly connection: ClientConnection; readonly timer: ClientTimer
  readonly projection: Projection<T>; readonly changed: (topic: Topic, value?: Json) => void; readonly remove: () => void
}

/** Remote reuse and invalidation; snapshots and listener delivery belong to Projections. */
class RemoteTopic<T> implements TopicLive<T> {
  private listeners = 0
  private active = false
  private ended = false
  private text: string | undefined
  private detach: (() => void) | undefined
  private dispose: (() => void) | undefined
  readonly live: Live<T>
  private readonly options: TopicOptions<T>
  constructor(options: TopicOptions<T>) {
    this.options = options
    this.live = Object.freeze({ read: options.projection.live.read, watch: this.watch })
  }
  private readonly reset = (refused: boolean): void => {
    this.text = undefined
    this.options.projection.set(refused ? this.options.refusedValue?.() : undefined)
    this.options.changed(this.options.topic)
  }
  readonly clear = (): void => { this.reset(false) }
  readonly lost = (): void => { this.detach = undefined; this.clear() }
  // A synchronous watch callback can stop or close this topic before watch returns.
  private readonly isActive = (): boolean => this.active && !this.ended
  readonly start = (): void => {
    if (!this.isActive()) { return }
    this.detach?.()
    const detach = this.options.connection.watch(this.options.topic, reply => {
      if (reply.kind === "refused") { this.detach?.(); this.detach = undefined; this.reset(true); return }
      if (reply.kind !== "value") { return }
      const next = canonicalJson(reply.value)
      if (next === this.text) { return }
      this.text = next
      this.options.projection.set(reply.value)
      this.options.changed(this.options.topic, reply.value)
    })
    if (!this.isActive()) { detach() }
    else { this.detach = detach }
  }
  private readonly stop = (): void => {
    this.active = false
    this.dispose?.(); this.dispose = undefined
    this.detach?.(); this.detach = undefined
    this.clear()
  }
  private readonly watch = (listener: () => void): (() => void) => {
    if (this.ended) { throw new CallError("unavailable", "never") }
    const unwatch = this.options.projection.live.watch(listener)
    this.listeners++
    this.dispose?.(); this.dispose = undefined
    try { if (!this.active) { this.active = true; this.start() } }
    catch (error) { this.listeners--; this.active = false; unwatch(); throw error }
    let attached = true
    return () => {
      if (!attached) { return }
      attached = false; unwatch(); this.listeners--
      if (this.listeners === 0 && !this.ended) {
        if (this.options.immediate) { this.stop() }
        else { this.dispose = this.options.timer.after(5000, () => { this.dispose = undefined; if (!this.listeners) { this.stop() } }) }
      }
    }
  }
  readonly close = (): void => {
    if (this.ended) { return }
    this.ended = true; this.stop(); this.options.projection.close(); this.options.remove()
  }
}

export class Topics {
  private readonly channels = new Map<string, RemoteTopic<unknown>>()
  private ended = false
  private readonly options: {
    readonly connection: ClientConnection; readonly timer: ClientTimer; readonly projections: Projections
    readonly changed: (topic: Topic, value?: Json) => void
  }
  constructor(options: Topics["options"]) { this.options = options }
  readonly get = <T>(topic: Topic, immediate = false, owner = "page", refusedValue?: () => T): TopicLive<T> => {
    if (this.ended) { throw new CallError("unavailable", "never") }
    const name = canonicalJson(topic as Json), key = `${owner}:${name}`
    const previous = this.channels.get(key)
    if (previous !== undefined) { return previous as TopicLive<T> }
    const channel = new RemoteTopic<T>({ ...this.options, topic, immediate, ...(refusedValue === undefined ? {} : { refusedValue }),
      projection: this.options.projections.create<T>(name), remove: () => { this.channels.delete(key) } })
    this.channels.set(key, channel)
    return channel
  }
  readonly ready = (): void => { for (const channel of this.channels.values()) { channel.start() } }
  readonly clear = (): void => { for (const channel of this.channels.values()) { channel.lost() } }
  readonly close = (): void => { this.ended = true; for (const channel of this.channels.values()) { channel.close() } }
}
