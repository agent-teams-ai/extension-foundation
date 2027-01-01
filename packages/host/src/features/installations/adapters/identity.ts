import { createHash, randomUUID } from "node:crypto"

export const freshIdentity = (): string => randomUUID()

import { canonicalJson } from "@extension-foundation/core"
import { jsonCopy } from "../domain/json.ts"
export const selectionPayload = (value: unknown): string => createHash("sha256").update(canonicalJson(jsonCopy(value))).digest("hex")
