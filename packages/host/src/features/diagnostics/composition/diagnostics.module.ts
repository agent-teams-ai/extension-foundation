import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { keepRecent } from "../application/use-cases/keep-recent.ts"
import type { DiagnosticEntry, Diagnostics } from "../contracts/diagnostics.ts"
import type { DiagnosticsPorts } from "./diagnostics.contracts.ts"
import { diagnosticsDeclaration } from "./diagnostics.declaration.ts"

export const diagnosticsModule = implement<DiagnosticsPorts>()(diagnosticsDeclaration, () =>
  Effect.sync(() => {
    const diagnostics: Diagnostics = keepRecent<DiagnosticEntry>()
    return { instance: diagnostics, capabilities: { "extension-foundation/host/diagnostics": diagnostics } }
  }),
)
