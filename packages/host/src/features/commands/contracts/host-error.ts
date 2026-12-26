import type { Json } from "@extension-foundation/core"

/** Every refusal of the Host that an application may see. `code` is an open list. */
export class HostError extends Error {
  readonly code: string
  readonly detail?: Json

  constructor(code: string, detail?: Json, message: string = code) {
    super(message)
    this.name = "HostError"
    this.code = code
    if (detail !== undefined) {
      this.detail = detail
    }
  }
}
