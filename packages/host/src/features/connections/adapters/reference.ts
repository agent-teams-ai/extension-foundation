import { randomUUID } from "node:crypto"

export const newReference = (): string => randomUUID()
