import type { Json } from "../manifest/index.ts"

// Two copies of the package in one process must recognize each other's errors.
const mark = Symbol.for("extension-foundation.call-error")

/** A refused call. `code` stays an open string: treat an unknown code as `failed`. */
export class CallError extends Error {
  readonly code: string
  readonly retry: "after-grant" | "never" | "later"
  declare readonly detail?: Json

  constructor(code: string, retry: "after-grant" | "never" | "later", detail?: Json) {
    super(`call refused: ${code}`)
    this.name = "CallError"
    this.code = code
    this.retry = retry
    if (detail !== undefined) {
      this.detail = detail
    }
    Object.defineProperty(this, mark, { value: true })
  }
}

const isCallError = (error: unknown): error is CallError =>
  error instanceof Error && Object.getOwnPropertyDescriptor(error, mark)?.value === true

/** A refusal as a value. Any other rejection is a bug and stays a rejection. */
export async function attempt<T>(call: Promise<T>): Promise<{ readonly ok: true; readonly value: T } | { readonly ok: false; readonly code: string; readonly detail?: Json }> {
  try {
    return { ok: true, value: await call }
  } catch (error) {
    if (!isCallError(error)) {
      throw error
    }
    return { ok: false, code: error.code, ...(error.detail === undefined ? {} : { detail: error.detail }) }
  }
}
