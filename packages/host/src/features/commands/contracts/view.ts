import type { DraftMatch, Json, ManifestSetting } from "@extension-foundation/core"
import type { Effect, Scope } from "effect"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { ObjectId } from "../../installations/contracts/object.ts"
import type { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { SettingsReview } from "../../settings/contracts/review.ts"
import type { CommandFailure } from "./commands.ts"
import type { OrdinaryDraftField, ItemDescription, ViewOpen } from "./view-data.ts"
import type { PluginFile } from "../../plugin-instance/contracts/files.ts"
export type { OrdinaryDraftField, ItemDescription, ViewOpen } from "./view-data.ts"

/** Host-internal source, resolved only from a connection-local reference. Never a page argument. */
export interface ResolvedSource {
  readonly revocation: number
  readonly executionId: string
  readonly installationId: string
  readonly generationId: string
  readonly contribution: string
  readonly plugin: string
  readonly area: string
}
export interface AuthorizedItem extends ItemDescription { readonly source: ResolvedSource }
export interface NestedItem { readonly item: AuthorizedItem; readonly input: Json; readonly sourceCurrent: () => boolean }
export interface NestedInspection { readonly items: readonly NestedItem[]; readonly parentCurrent: () => boolean }
/** V2 implements this extension before composition exposes it. There are no callable S8 stubs. */
export interface SettingsPart extends SettingsReview { readonly fields: readonly ManifestSetting[] }
/** A single app-admitted opening; current must remain false after its owner revokes it. */
export interface ViewInstance { readonly target: string; readonly input: Json; readonly current: () => boolean; readonly observeSettlement?: (settled: Promise<void>) => void }
export interface ViewCallResult { readonly value: Json; readonly current: () => boolean }
export interface ViewCommands {
  readonly changes: (listener: () => void) => Effect.Effect<void, never, Scope.Scope>
  readonly viewItems: (place: string, by: Subject) => Effect.Effect<readonly AuthorizedItem[], CommandFailure>
  readonly openView: (request: ViewOpen, by: Subject) => Effect.Effect<AuthorizedItem, CommandFailure>
  /** Inspect a declared child point under an exact live parent source; no child is opened. */
  readonly nestedItems: (parent: ResolvedSource, place: string, input: Json, by: Subject) => Effect.Effect<NestedInspection, CommandFailure>
  readonly assetFile: (from: ResolvedSource, view: number, part: "web" | "style") => Effect.Effect<PluginFile, CallFailed>
  readonly callFrom: (from: ResolvedSource, target: string, request: { readonly input: Json; readonly open: readonly ObjectId[]; readonly instance?: ViewInstance }, by: Subject) => Effect.Effect<ViewCallResult, CallFailed>
  readonly watchState: (from: ResolvedSource, wanted: { readonly state: string; readonly itemKey?: Json; readonly ordinaryDraftFields?: readonly OrdinaryDraftField[] }, by: Subject, observer: { readonly value: (value: Json, drafts?: readonly DraftMatch[]) => void; readonly refused: (failure: CallFailed) => void }) => Effect.Effect<void, CallFailed, Scope.Scope>
}
