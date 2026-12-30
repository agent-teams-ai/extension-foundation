import type { Json } from "@extension-foundation/core"
import { HostError } from "../../commands/contracts/host-error.ts"
import { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { Refusal } from "../application/ports/page.ts"

const safeDetail = (value: Json): Json => {
  if (Array.isArray(value)) {return value.map(safeDetail)}
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !["reason", "message", "stack", "path", "cause"].includes(key)).map(([key, entry]) => [key, safeDetail(entry)]))
  }
  return value
}
export const refusalOf = (error: unknown): Refusal => {
  if (!(error instanceof HostError) && !(error instanceof CallFailed)) {return { code: "failed", retry: "never" }}
  return { code: error.code, retry: error.retry ?? "never", ...(error.detail === undefined ? {} : { detail: safeDetail(error.detail) }) }
}
