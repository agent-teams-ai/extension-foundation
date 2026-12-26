import type { Binding } from "./wiring.ts"

const id = (name: string): string => `extension-foundation/host/${name}`
const row = (slot: string, provider: string): Binding => ({ module: id("questions/default"), slot, provider: id(provider) })

export const questionsBindings: readonly Binding[] = [
  row("grants", "grants/default"),
  row("history", "history/memory"),
  row("rights", "rights/memory"),
  row("storage", "storage/memory"),
]
