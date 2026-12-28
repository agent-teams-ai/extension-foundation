import { canonicalJson } from "@extension-foundation/core/run"
import type { Json } from "@extension-foundation/core"
import type { ServerMessage } from "../features/connections/contracts/messages.ts"

const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)
const keys = (value: Record<string, unknown>, required: readonly string[], optional: readonly string[] = []): boolean =>
  required.every(key => Object.hasOwn(value, key)) && Object.keys(value).every(key => required.includes(key) || optional.includes(key))
const id = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0

/** A hostile or corrupt transport frame never becomes a partial projection. */
export function decode(text: string): ServerMessage {
  if (new TextEncoder().encode(text).byteLength > 1_048_576) {throw new Error("too-large")}
  const message: unknown = JSON.parse(text)
  if (!object(message)) {throw new Error("bad-message")}
  switch (message.kind) {
    case "ready": if (keys(message, ["kind"])) {return { kind: "ready" };} break
    case "refused-format": if (keys(message, ["kind", "format"]) && message.format === 1) {return { kind: "refused-format", format: 1 };} break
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
  throw new Error("bad-message")
}
