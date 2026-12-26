import type { Json } from "@extension-foundation/core"

/** Every refusal of the Host that an application may see. `code` is an open list. */
export class HostError extends Error {
  readonly code: string
  readonly detail?: Json
  /** Of a refused call: whether it may pass after a grant or a later try. */
  readonly retry?: "after-grant" | "never" | "later"

  constructor(code: string, detail?: Json, message: string = code, retry?: HostError["retry"]) {
    super(message)
    this.name = "HostError"
    this.code = code
    if (detail !== undefined) {
      this.detail = detail
    }
    if (retry !== undefined) {
      this.retry = retry
    }
  }
}
