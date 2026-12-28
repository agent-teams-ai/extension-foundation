import { Effect } from "effect"
import { parseManifest } from "../../domain/records.ts"
import { recordKey } from "../../domain/record-key.ts"
import type { ObjectId } from "../ports/installation.ts"
import { readRecord } from "./access.ts"
import { protectedSets } from "./protected-sets.ts"
import type { States } from "./state-lookup.ts"

export const objectStateDeclaration = (states: States, request: { readonly area: string; readonly plugin: string; readonly set: string; readonly state: string; readonly from: ObjectId }) => Effect.gen(function* () {
  const { area, plugin, set, state, from } = request
  const digest = (yield* protectedSets(states.records, { area, plugin })).get(set)
  const storedManifest = digest === undefined ? undefined : yield* readRecord(states.records, "manifest", recordKey(area, digest))
  const manifest = storedManifest === undefined ? undefined : parseManifest(storedManifest.value)
  if (digest !== undefined && manifest === undefined) {return yield* states.records.failures.storage({ code: "set-manifest", set })}
  const found = manifest?.state.find(one => one.id === state)
  const declared = found?.for === "object" && found.object?.type === from.type ? found : undefined
  return declared
})
