import type { ClientTimer, Transport } from "../../../src/client/index.ts"
import type { ClientMessage, ServerMessage } from "../../../src/features/connections/contracts/messages.ts"

export class FakeTimer implements ClientTimer {
  private time = 0
  private readonly work = new Set<{ readonly at: number; readonly run: () => void }>()
  readonly after = (milliseconds: number, run: () => void): (() => void) => {
    const entry = { at: this.time + milliseconds, run }
    this.work.add(entry)
    return () => { this.work.delete(entry) }
  }
  readonly advance = (milliseconds: number): void => {
    const end = this.time + milliseconds
    for (;;) {
      const next = [...this.work].filter(entry => entry.at <= end).sort((a, b) => a.at - b.at)[0]
      if (next === undefined) break
      this.work.delete(next); this.time = next.at; next.run()
    }
    this.time = end
  }
  readonly count = (): number => this.work.size
}

export interface Peer {
  readonly messages: ClientMessage[]
  readonly deliver: (message: ServerMessage) => void
  readonly raw: (text: string) => void
  readonly disconnect: () => void
  readonly closes: () => number
}
export class MemoryTransport implements Transport {
  readonly peers: Peer[] = []
  private readonly waits: ((peer: Peer) => void)[] = []
  readonly opened = (): Promise<Peer> => new Promise(resolve => { this.waits.push(resolve) })
  readonly open: Transport["open"] = on => {
    let closes = 0
    const peer: Peer = { messages: [], deliver: message => on.message(JSON.stringify(message)), raw: on.message,
      disconnect: on.closed, closes: () => closes }
    this.peers.push(peer)
    return { close: () => { closes++ }, send: text => {
      const message = JSON.parse(text) as ClientMessage
      peer.messages.push(message)
      if (message.kind === "hello") { peer.deliver({ kind: "ready" }); this.waits.shift()?.(peer) }
    } }
  }
}

export function watchOf(peer: Peer, part: string) {
  const message = peer.messages.find(message => message.kind === "watch" && message.topic.part === part)
  if (message?.kind !== "watch") throw new Error(`missing watch ${part}`)
  return message
}

export function lastAsk(peer: Peer) {
  const message = peer.messages.findLast(message => message.kind === "ask")
  if (message?.kind !== "ask") throw new Error("missing ask")
  return message
}
