import type { Transport } from "./contracts.ts"

/** The adapter returns a cancellation function; clocks in tests never wait on wall time. */
export interface ClientTimer { readonly after: (milliseconds: number, run: () => void) => () => void }
export interface ClientError { readonly subscription: string; readonly cause: unknown }
/** A borrowed SHA-256 operation supplied by the page owner. */
export interface ClientDigest { readonly digest: (algorithm: "SHA-256", data: Uint8Array<ArrayBuffer>) => Promise<ArrayBuffer> }
export interface ClientOptions {
  readonly transport: Transport
  /** Explicit page-owner budget; no asset loading is available unless configured. */
  readonly assets?: { readonly budgetBytes: number; readonly maxTransfers: number; readonly crypto: ClientDigest }
  readonly timer?: ClientTimer
  readonly reportError?: (error: ClientError) => void
}

export const browserTimer: ClientTimer = {
  after: (milliseconds, run) => {
    const handle = setTimeout(run, milliseconds)
    return () => { clearTimeout(handle) }
  },
}

export const pageError = (error: ClientError): void => {
  queueMicrotask(() => { throw new Error(`plugin client subscription: ${error.subscription}`, { cause: error.cause }) })
}
