import type { Json } from "@extension-foundation/core"
import { Type } from "typebox"
import type { Static } from "typebox"
import { Value } from "typebox/value"

const text = Type.String({ minLength: 1 })
const instant = Type.Number({ minimum: 0 })
const deletion = Type.Object({ operation: text, at: instant, reason: Type.Union([Type.Literal("explicit"), Type.Literal("expired")]) }, { additionalProperties: false })
const archive = Type.Object({
  key: Type.Object({ area: text, plugin: text }, { additionalProperties: false }),
  version: text, digest: text, source: text, data: text, installationId: text,
  generation: Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }),
  deleting: Type.Optional(deletion),
  removedAt: instant, expiresAt: Type.Optional(instant),
}, { additionalProperties: false })
export type DeleteIntent = Static<typeof deletion>
export const parseDeleteIntent = (value: Json): DeleteIntent | undefined => Value.Check(deletion, value) ? value : undefined
export type ArchiveRecord = Static<typeof archive>
export const parseArchive = (value: Json): ArchiveRecord | undefined =>
  Value.Check(archive, value) && (value.expiresAt === undefined || value.expiresAt >= value.removedAt) ? value : undefined
