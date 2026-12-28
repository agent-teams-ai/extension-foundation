import type { Manifest } from "@extension-foundation/core"
import type { Effect, Scope } from "effect"
import type { Failure, Failures } from "./failures.ts"
import type { Admission, Files, Installation, InstallationSlot, Packages, PluginKey, Selection, TechnicalSelection } from "./records.ts"
import type { Neighbours } from "./runtime.ts"
import type { Settling } from "../use-cases/settle.ts"

export interface VersionData { readonly manifest: Manifest; readonly digest: string; readonly set: string }
export type VersionPreparation =
  | { readonly kind: "same" }
  | { readonly kind: "retained" }
  | { readonly kind: "fresh"; readonly key: PluginKey; readonly to: VersionData }
  | { readonly kind: "migrate"; readonly key: PluginKey; readonly from: VersionData; readonly to: VersionData; readonly later?: VersionData; readonly keep: readonly string[] }
  | { readonly kind: "take-back"; readonly key: PluginKey; readonly from: VersionData; readonly to: VersionData; readonly before: string; readonly keep: readonly string[] }

/** Accepted facts are taken from the reservation, never from an editable second binding. */
export interface VersionApplicationInput {
  readonly reservation: InstallationSlot
  readonly current: Installation
  readonly targetManifest: Manifest
  readonly preparation: VersionPreparation
  readonly source?: { readonly source: string; readonly digest: string }
  readonly deadline: number
  readonly admit: Admission<unknown, never>
  readonly hostOpen: Effect.Effect<void, unknown>
  /** Reads reviewed plan/affected operations outside D2 custody. Never placed inside admit. */
  readonly recheck: () => Effect.Effect<void, unknown>
  readonly isCurrent: () => boolean
  readonly mode: "live" | "inactive"
}
export interface VersionOutcome {
  readonly operation: string
  readonly publication: "pending" | "not-requested" | "committed" | "rejected" | "refused"
  readonly reason?: string
  readonly adoption: "pending" | "matched" | "degraded" | "superseded" | "not-requested"
  readonly cleanup: "pending" | "complete" | "degraded"
  readonly holds: readonly string[]
}
export interface VersionProgress extends VersionOutcome {
  /** Continuation owner of this original accepted work; never inferred from durable stageClaimed. */
  readonly ownership: "host" | "native"
}
export interface AdoptionGuard { readonly signal: AbortSignal; readonly current: () => boolean }
export interface VersionIdentity { readonly installationId: string; readonly generationId: string; readonly headRevision: string }
export interface VersionRunning<Ports> {
  readonly captureInactive: (expected: Installation) => { readonly current: () => boolean } | undefined
  readonly status: (key: PluginKey) => "stopped" | "starting" | "running" | "stopping" | "failed"
  readonly reconcile: (key: PluginKey, operation: string) => Effect.Effect<VersionOutcome | undefined>
  readonly hold: (key: PluginKey, wait: number) => Effect.Effect<void, unknown, Scope.Scope>
  readonly update: (change: {
    readonly current: Installation; readonly next: Installation; readonly manifest: Manifest; readonly ports: Ports
    readonly reservation: InstallationSlot; readonly deadline: number; readonly admit: Admission<unknown, never>
    readonly adopt: (selected: Installation, guard: AdoptionGuard) => Effect.Effect<VersionIdentity, unknown>
  }) => Effect.Effect<VersionOutcome, unknown>
  readonly captureRetirement: (expected: Installation) => { readonly executionId: string; readonly current: () => boolean } | undefined
}
export interface VersionApplicationPorts<Ports, Relations, Entry> extends Settling<Ports, Relations, Entry> {
  readonly neighbours: Neighbours<Ports, Relations, Entry> & { readonly running: VersionRunning<Ports> }
  readonly selection: Selection
  readonly technicalSelection: TechnicalSelection
  readonly files: Files
  readonly sources: { readonly packages: Packages }
  readonly archive: { readonly saveManifest: (area: string, digest: string, manifest: Manifest) => Effect.Effect<void, Failure> }
  readonly versionPreparation: {
    readonly prepare: (input: Exclude<VersionPreparation, { readonly kind: "same" | "retained" }>) => Effect.Effect<{ readonly status: string; readonly set: string; readonly digest: string }, unknown>
  }
  readonly failures: Pick<Failures, "revision" | "storage">
}
