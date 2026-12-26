import { createHash } from "node:crypto"

/** The digest a one-time grant is bound to. */
export const sha256 = (text: string): string => `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`
