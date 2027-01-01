import { canonicalJson } from "@extension-foundation/core/run"
import type { Json } from "@extension-foundation/core"
import type { ServerMessage } from "../features/connections/contracts/messages.ts"

const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)
const keys = (value: Record<string, unknown>, required: readonly string[], optional: readonly string[] = []): boolean =>
  required.every(key => Object.hasOwn(value, key)) && Object.keys(value).every(key => required.includes(key) || optional.includes(key))
const id = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0

function asset(message: Record<string, unknown>): ServerMessage | undefined {
  switch (message.kind) {
    case "asset-frame":
      if (keys(message, ["kind", "id", "offset", "total", "digest", "data"]) && id(message.id) && message.id > 0
        && id(message.offset) && id(message.total) && typeof message.digest === "string" && typeof message.data === "string") {
        return { kind: "asset-frame", id: message.id, offset: message.offset, total: message.total,
          digest: message.digest, data: message.data }
      }
      break
    case "asset-aborted":
      if (keys(message, ["kind", "id"]) && id(message.id) && message.id > 0) {return { kind: "asset-aborted", id: message.id }}
      break
    case "asset-complete":
      if (keys(message, ["kind", "id"]) && id(message.id) && message.id > 0) {return { kind: "asset-complete", id: message.id }}
      break
  }
  return
}

function answer(message: Record<string, unknown>): ServerMessage | undefined {
  switch (message.kind) {
    case "answer": case "value":
      if (keys(message, ["kind", "id", "value"]) && id(message.id)) {
        canonicalJson(message.value as Json)
        return { kind: message.kind, id: message.id, value: message.value as Json }
      }
      break
    case "refused":
      if (keys(message, ["kind", "id", "code", "retry"], ["detail"]) && id(message.id) && typeof message.code === "string"
        && ["never", "later", "after-grant"].includes(String(message.retry))) {
        if (message.detail !== undefined) {canonicalJson(message.detail as Json)}
        return { kind: "refused", id: message.id, code: message.code, retry: message.retry as "never" | "later" | "after-grant",
          ...(message.detail === undefined ? {} : { detail: message.detail as Json }) }
      }
  }
  return
}

/** A hostile or corrupt transport frame never becomes a partial projection. */
export function decode(text: string): ServerMessage {
  // UTF-8 never uses fewer bytes than UTF-16 code units; bound allocation before encoding.
  if (text.length > 1_048_576 || new TextEncoder().encode(text).byteLength > 1_048_576) {throw new Error("too-large")}
  const message: unknown = JSON.parse(text)
  if (!object(message)) {throw new Error("bad-message")}
  if (message.kind === "ready" && keys(message, ["kind"])) {return { kind: "ready" }}
  if (message.kind === "refused-format" && keys(message, ["kind", "format"]) && message.format === 1) {return { kind: "refused-format", format: 1 }}
  const parsed = asset(message) ?? answer(message)
  if (parsed !== undefined) {return parsed}
  throw new Error("bad-message")
}
