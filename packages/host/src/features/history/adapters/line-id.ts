import { createHash, randomUUID } from "node:crypto"

export const newLineId = (): string => randomUUID()

/** The same text always gives the same ID, so the store keeps one line. */
export const lineIdOf = (text: string): string => createHash("sha256").update(text).digest("hex")
