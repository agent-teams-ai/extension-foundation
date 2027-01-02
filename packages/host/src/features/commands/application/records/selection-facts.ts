import { jsonRoundtrip } from "./json-roundtrip.ts"
import { canonicalJson } from "@extension-foundation/core"
import type { OperationBinding, SelectionRequest } from "../ports/records.ts"

/** Detach interface-shaped inert records before deterministic JSON encoding. */
export const selectionFactBytes = (value: SelectionRequest | OperationBinding): string =>
  canonicalJson(jsonRoundtrip(value))
