import type { JsonSchema } from "./types.ts"

/** Host response for one-finding-per-contributor advisory collection. */
export const collectionOutput = (finding: JsonSchema): JsonSchema => ({
  type: "array", items: { anyOf: [
    { type: "object", properties: { source: { type: "string" }, status: { const: "finding" }, value: finding },
      required: ["source", "status", "value"], additionalProperties: false },
    { type: "object", properties: { source: { type: "string" },
      status: { enum: ["empty", "denied", "failed", "invalid", "timeout", "unavailable"] } },
      required: ["source", "status"], additionalProperties: false },
  ] },
})
