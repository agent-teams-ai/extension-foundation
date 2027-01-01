// TEST-only observation around the real browser transport; no frame is forged or delayed.
import type { Transport } from '@extension-foundation/host/client'

function frame(text: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(text)
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
  } catch { return undefined }
}
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)

export function observeDelivery(base: Transport) {
  const replies = new Set<number>()
  const replyWaiters = new Map<number, () => void>()
  const stateWaiters = new Map<number, () => void>()
  let highestStateRevision = -1
  let stateTopic: number | undefined
  let overflow = false
  const transport: Transport = {
    open: on => {
      const actual = base.open({
        closed: on.closed,
        message: text => {
          on.message(text) // preserve real client delivery, ordering and failure
          const message = frame(text)
          if (message === undefined || typeof message['id'] !== 'number' || !Number.isSafeInteger(message['id'])) return
          const id = message['id']
          if (id === stateTopic && message['kind'] === 'value' && record(message['value'])
            && record(message['value']['value']) && typeof message['value']['value']['revision'] === 'number') {
            highestStateRevision = Math.max(highestStateRevision, message['value']['value']['revision'])
            for (const [revision, done] of stateWaiters) if (revision <= highestStateRevision) { done(); stateWaiters.delete(revision) }
          }
          if (message['kind'] !== 'answer' && message['kind'] !== 'refused') return
          if (!replies.has(id) && replies.size >= 128) { overflow = true; return }
          replies.add(id); replyWaiters.get(id)?.(); replyWaiters.delete(id)
        },
      })
      return {
        send: text => {
          const message = frame(text)
          if (message?.['kind'] === 'watch' && typeof message['id'] === 'number' && record(message['topic'])
            && message['topic']['part'] === 'state' && message['topic']['state'] === 'bob/history/label'
            && !Object.hasOwn(message['topic'], 'key')) stateTopic = message['id']
          actual.send(text)
        },
        close: () => actual.close(),
      }
    },
  }
  return {
    transport,
    processed: (id: number) => {
      if (overflow || replyWaiters.size >= 128 || replyWaiters.has(id)) return Promise.reject(new Error('p41-delivery-observer-capacity'))
      return replies.has(id) ? Promise.resolve() : new Promise<void>(resolve => { replyWaiters.set(id, resolve) })
    },
    stateObserved: (revision: number) => {
      if (overflow || stateWaiters.size >= 128 || stateWaiters.has(revision)) return Promise.reject(new Error('p41-delivery-observer-capacity'))
      return highestStateRevision >= revision ? Promise.resolve() : new Promise<void>(resolve => { stateWaiters.set(revision, resolve) })
    },
  }
}
