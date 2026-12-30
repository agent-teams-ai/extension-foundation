import { manifestSchema } from "@extension-foundation/core"
import type { Json, Manifest } from "@extension-foundation/core"
import { Type } from "typebox"
import type { Static } from "typebox"
import { Value } from "typebox/value"
import { custodyRecord, selectionProposalRecord, validCustody } from "./selection-record.ts"

const closed = { additionalProperties: false }
const text = Type.String()
const installation = Type.Object({ ...selectionProposalRecord.properties, ...custodyRecord }, closed)
const choices = Type.Object(
  {
    // Closed, else a key with a line break would not match the default key pattern and would pass unchecked.
    picked: Type.Record(Type.String(), text, closed),
    order: Type.Record(Type.String(), Type.Array(text), closed),
  },
  closed,
)
const state = Type.Object({ value: Type.Unsafe<Json>({}), activity: text, madeFrom: Type.Optional(Type.String({ minLength: 1 })), movedFrom: Type.Optional(Type.Object({ key: text, revision: Type.Integer({ minimum: 1 }) }, closed)) }, closed)

export type InstallationRecord = Static<typeof installation>
export type ChoicesRecord = Static<typeof choices>
export type StateRecordValue = Static<typeof state>

// Each parser answers `undefined` for a corrupt record. The caller reports it and leaves it as it is.
export const parseInstallation = (value: Json): InstallationRecord | undefined =>
  Value.Check(installation, value) && validCustody(value) ? value : undefined
export const parseChoices = (value: Json): ChoicesRecord | undefined =>
  Value.Check(choices, value) ? value : undefined
export const parseState = (value: Json): StateRecordValue | undefined => (Value.Check(state, value) ? value : undefined)

const isManifest = (value: unknown): value is Manifest => Value.Check(manifestSchema, value)
export const parseManifest = (value: Json): Manifest | undefined => (isManifest(value) ? value : undefined)
