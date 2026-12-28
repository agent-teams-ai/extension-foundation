import type { Manifest } from "@extension-foundation/core"
import type { Installation, InstallationSlot, PendingDraft, Subject } from "../ports/records.ts"
import type { versionFacts } from "./version-facts.ts"
import type { VersionChoice } from "../../domain/version-choice.ts"
import type { VersionPreparation } from "../ports/version-application.ts"

export function versionDraft(slot: InstallationSlot, current: Installation, manifest: Manifest,
  input: { readonly operation: string; readonly by: Subject; readonly at: number; readonly facts: NonNullable<ReturnType<typeof versionFacts>>;
    readonly decision: VersionChoice; readonly data: string; readonly preparation: VersionPreparation }): PendingDraft {
  const { facts } = input
  const previous = input.decision.action === "update" ? { version: current.version, digest: current.digest, source: current.source, data: current.data, at: input.at }
    : input.preparation.kind === "take-back" && current.previous?.data !== current.data ? current.previous : undefined
  const later = input.decision.action === "rollback" ? current.later ?? { version: current.version, digest: current.digest, source: current.source, data: current.data, at: input.at } : undefined
  return { binding: { operation: input.operation, by: input.by, ...input.decision }, installationId: current.installationId, basis: slot.basis,
    request: { domainId: slot.domainId, attemptId: input.operation, basis: slot.basis,
      expectedHead: { generationId: current.generationId, revision: current.headRevision },
      candidate: { generationId: facts.generationId, closureId: facts.digest, contract: { id: "extension-foundation/plugin", revision: "1" }, profile: "cooperative-operation-v1" } },
    target: { version: manifest.version, digest: facts.digest, source: facts.source, data: input.data, at: input.at },
    selection: { key: current.key, domainId: slot.domainId, installationId: current.installationId, generationId: facts.generationId,
      headRevision: facts.headRevision, basis: facts.headRevision, generation: current.generation + 1, data: input.data,
      version: manifest.version, digest: facts.digest, source: facts.source, enabled: current.enabled, runsAs: current.runsAs,
      ...(previous === undefined ? {} : { previous }), ...(later === undefined ? {} : { later }) },
  }
}
