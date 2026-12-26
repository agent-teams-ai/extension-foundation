import { randomUUID } from "node:crypto"

export const newActivity = (): string => randomUUID()
