import type { Json, ManifestContribution } from "@extension-foundation/core"
import type { Cause, Effect, Scope } from "effect"
import type { AreaState } from "../records/area-state.ts"
import type { Installation, Installations, Subject } from "./records.ts"
export type ViewFailure = Cause.YieldableError & { readonly _tag: "CallFailed"; readonly code: string; readonly retry: "after-grant" | "never" | "later" }
export interface Source { readonly revocation: number; readonly area: string; readonly plugin: string; readonly installationId: string; readonly generationId: string; readonly executionId: string; readonly contribution: string }
export interface Runtime { readonly executionId: string; readonly current: () => boolean }
export interface Resolved { readonly source: Source; readonly installation: Installation; readonly contribution: ManifestContribution; readonly runtime: Runtime }
export interface ViewSources {
  readonly revocation: (key: { readonly area: string; readonly plugin: string }) => number
  readonly installations: Installations
  readonly running: { readonly observe: (key: { readonly area: string; readonly plugin: string }) => Runtime | undefined }
  readonly contracts: () => ReadonlyMap<string, string>
  readonly fail: (code: string, retry: ViewFailure["retry"]) => ViewFailure
}
export interface StateObserver { readonly value: (value: Json) => void; readonly refused: (failure: ViewFailure) => void }
export interface ScopedChanges { readonly changes: (area: string, listener: () => void) => Effect.Effect<void, never, Scope.Scope> }
export type ViewArea = AreaState
export type ViewSubject = Subject
