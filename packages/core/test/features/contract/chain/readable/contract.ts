import { Type } from "typebox"
import { defineNeeds, defineOperation, defineReadableState } from "../../../../../src/features/contract/index.ts"

// What a generated contract package of another plugin contains.
export const refreshed = defineReadableState("bob/history/refreshed", { value: Type.String(), initial: "" })
export const entries = defineReadableState("bob/history/entries", { key: Type.Object({ repositoryId: Type.String() }), value: Type.Number(), initial: 0 })
export const count = defineOperation("acme/readers/count", { input: Type.Object({}), output: Type.Number(), uses: [refreshed, entries] })
export const readerNeeds = defineNeeds(refreshed, entries)
