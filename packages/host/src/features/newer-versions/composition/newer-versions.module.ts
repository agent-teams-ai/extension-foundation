import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { findNewer } from "../application/use-cases/find-newer-versions.ts"
import type { NewerVersions } from "../contracts/newer-versions.ts"
import type { NewerVersionsPorts } from "./newer-versions.contracts.ts"
import { newerVersionsDeclaration } from "./newer-versions.declaration.ts"
export const newerVersionsModule = implement<NewerVersionsPorts>()(newerVersionsDeclaration, ({ packages, installations }) => Effect.sync(() => {
  const newer: NewerVersions = Object.freeze({ find: (installed: Parameters<NewerVersions["find"]>[0]) => findNewer(packages, installations, installed) })
  return { instance: newer, capabilities: { "extension-foundation/host/newer-versions": newer } }
}))
