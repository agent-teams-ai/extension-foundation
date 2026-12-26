import { Type } from "typebox"
import { defineCapability } from "./capabilities.ts"
import type { SecretHeader } from "./settings.ts"

const method = Type.Union([
  Type.Literal("GET"), Type.Literal("HEAD"), Type.Literal("POST"), Type.Literal("PUT"), Type.Literal("PATCH"), Type.Literal("DELETE"),
])
// A secret setting carries its name when it is read; the plugin only hands it on.
const secretHeader = Type.Unsafe<SecretHeader>(Type.Object({
  secret: Type.Object({ secret: Type.Literal(true), name: Type.String() }),
  prefix: Type.Optional(Type.String()),
}))

/** Requests to the network. The Host sends them, only to the origins that `only.to` names. */
export const http = Object.freeze({
  request: defineCapability("host/http.request", {
    effect: "send",
    input: Type.Object({
      url: Type.String(),
      method: Type.Optional(method),
      headers: Type.Optional(Type.Record(Type.String(), Type.Union([Type.String(), secretHeader]))),
      body: Type.Optional(Type.String()),
    }),
    output: Type.Object({ status: Type.Integer(), headers: Type.Record(Type.String(), Type.String()), body: Type.String() }),
    only: { schema: Type.Object({ to: Type.Array(Type.String()) }, { additionalProperties: false }), required: true },
  }),
})
