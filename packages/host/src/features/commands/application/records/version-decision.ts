import { jsonRoundtrip } from "./json-roundtrip.ts"
import { canonicalJson } from "@extension-foundation/core"
import type { Installation } from "../ports/records.ts"

export const reviewBytes = (value: unknown): string => canonicalJson(jsonRoundtrip(value))

/** Numeric slot changes during reservation/staging do not change the reviewed logical decision. */
export const versionDecision = (value: { readonly [key: string]: unknown; readonly replaces?: { readonly version: string; readonly revision: number } }): string =>
  reviewBytes({ ...value, ...(value.replaces === undefined ? {} : { replaces: { version: value.replaces.version } }) })

export const installationDecision = (value: Installation): string => {
  const { revision: _revision, generationSequence: _sequence, pending: _pending, receipts: _receipts, ...selected } = value
  return reviewBytes(selected)
}
