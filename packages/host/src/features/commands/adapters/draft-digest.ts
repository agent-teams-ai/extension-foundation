import { createHash } from "node:crypto"
import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
/** Canonical JSON / SHA-256 equality hint; no claim of secrecy or permission. */
export const draftDigest = (value: Json): string => `sha256:${createHash("sha256").update(canonicalJson(value), "utf8").digest("hex")}`
