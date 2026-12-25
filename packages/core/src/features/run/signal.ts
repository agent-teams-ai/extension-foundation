import { CallError } from "../errors/index.ts"
import type { Signal } from "../contract/index.ts"

declare const AbortController: { new (): { readonly signal: Signal; abort(): void } }

export const createAbort = (): { readonly signal: Signal; abort(): void } => new AbortController()

export const unavailable = (): CallError => new CallError("unavailable", "never")

/**
 * Starts `work` unless the signal already fired. Once it fires, the caller gets `cancelled`
 * at once; a later answer or error of `work` is dropped.
 */
export function whileLive<T>(signal: Signal, work: () => Promise<T>): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(unavailable())
  }
  return new Promise<T>((resolve, reject) => {
    const cancel = (): void => reject(new CallError("cancelled", "later"))
    signal.addEventListener("abort", cancel, { once: true })
    const settled = (): void => signal.removeEventListener("abort", cancel)
    const started = (async () => await work())()
    started.then(resolve, reject)
    started.then(settled, settled)
  })
}
