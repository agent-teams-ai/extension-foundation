import type { Readable, Writable } from 'node:stream'

const maxFrame = 16 * 1024
/** One bounded TEST channel. Input commands may not overlap. */
export function pairedInbox(stream: Readable, capacity: number, rejectWhileBusy: boolean) {
  let buffer = Buffer.alloc(0), ended = false, busy = false
  let failure: Error | undefined, wake: (() => void) | undefined
  const queue: unknown[] = []
  const signal = () => { const next = wake; wake = undefined; next?.() }
  const fail = (code: string) => { failure ??= new Error(code); stream.pause(); signal() }
  stream.on('data', (chunk: Buffer) => {
    if (failure !== undefined) return
    buffer = Buffer.concat([buffer, chunk])
    for (;;) {
      const index = buffer.indexOf(10)
      if (index < 0) { if (buffer.length > maxFrame) fail('paired-frame-too-large'); break }
      if (index > maxFrame) { fail('paired-frame-too-large'); break }
      const bytes = buffer.subarray(0, index); buffer = buffer.subarray(index + 1)
      if ((rejectWhileBusy && busy) || queue.length >= capacity) { fail('paired-command-overlap'); break }
      try { queue.push(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))) } catch { fail('paired-bad-json'); break }
      signal()
    }
  })
  stream.once('end', () => { ended = true; if (buffer.length !== 0) fail('paired-truncated-frame'); signal() })
  stream.once('error', () => fail('paired-stream-error'))
  return {
    async take(): Promise<unknown | undefined> {
      while (queue.length === 0 && failure === undefined && !ended) await new Promise<void>(resolve => { wake = resolve })
      if (failure !== undefined) throw failure
      if (queue.length === 0) return undefined
      busy = true
      return queue.shift()
    },
    done: () => { busy = false },
  }
}
export function pairedSend(stream: Writable, value: unknown): void {
  const frame = JSON.stringify(value) + '\n'
  if (Buffer.byteLength(frame) > maxFrame) throw new Error('paired-frame-too-large')
  stream.write(frame)
}
