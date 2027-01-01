// TEST-only observer of real frames. It never constructs or modifies a Host reply.
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
function parse(text: string): Record<string, unknown> | undefined {
  try { const value: unknown = JSON.parse(text); return object(value) ? value : undefined } catch { return undefined }
}

/** Observe each actual socket frame immediately before passing it unchanged to connection.receive. */
export function observeBobSave(sendReal: (frame: string) => void) {
  const first = deferred<number>()
  const held = deferred<void>()
  const second = deferred<number>()
  const secondAnswer = deferred<void>()
  const refused = deferred<{ readonly code: string; readonly retry: string }>()
  let firstId: number | undefined
  let secondId: number | undefined
  let heldFrame: string | undefined
  let hold = false
  let count = 0
  return {
    received: (text: string) => {
      const frame = parse(text)
      if (frame?.['kind'] !== 'ask' || frame['command'] !== 'callFrom' || typeof frame['id'] !== 'number' || !Number.isSafeInteger(frame['id']) || !object(frame['args'])) return
      const args = frame['args']
      if (args['target'] !== 'bob/history/save-label' || !object(args['input']) || typeof args['input']['value'] !== 'string') return
      count++
      if (firstId === undefined) { firstId = frame['id']; first.resolve(firstId) }
      else if (secondId === undefined) { secondId = frame['id']; second.resolve(secondId) }
    },
    holdFirstAnswer: () => { if (hold || firstId !== undefined) throw new Error('p41-hold-must-be-armed-before-dispatch'); hold = true },
    send: (text: string) => {
      const frame = parse(text)
      if (secondId !== undefined && frame?.['id'] === secondId && frame['kind'] === 'answer') secondAnswer.resolve()
      if (firstId !== undefined && frame?.['id'] === firstId) {
        if (frame['kind'] === 'refused' && typeof frame['code'] === 'string' && typeof frame['retry'] === 'string') {
          refused.resolve({ code: frame['code'], retry: frame['retry'] })
        }
        if (hold && frame['kind'] === 'answer') {
          if (heldFrame !== undefined) throw new Error('p41-duplicate-held-answer')
          heldFrame = text; held.resolve(); return
        }
      }
      sendReal(text)
    },
    releaseAnswer: () => {
      if (heldFrame === undefined) throw new Error('p41-no-held-answer')
      const text = heldFrame; heldFrame = undefined; hold = false; sendReal(text)
    },
    releaseOrDisarm: () => {
      hold = false
      if (heldFrame !== undefined) { const text = heldFrame; heldFrame = undefined; sendReal(text) }
    },
    first: first.promise,
    second: second.promise,
    secondAnswer: secondAnswer.promise,
    held: held.promise,
    refused: refused.promise,
    count: () => count,
    hasHeldAnswer: () => heldFrame !== undefined,
  }
}
