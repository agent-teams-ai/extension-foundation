import type { ChoiceReview } from "../../commands/contracts/commands.ts"
import type { DraftMatch, Json, ManifestSetting, Prepared } from "@extension-foundation/core"
import type { ActivityPage, HistoryFilter, InstallPreview, RemovalPreview, RollbackData, RollbackPreview, OperationStatus, Allowed, Changed, ObjectId, Permissions, PluginView, Questionnaire, QuestionAnswer, Wider } from "../../commands/contracts/host.ts"
import type { ItemDescription } from "../../commands/contracts/view-data.ts"
import type { SettingsEdit, SettingsOwner, SettingsReview } from "../../settings/contracts/review.ts"
import type { AssetRequest, ViewFrom } from "./claim.ts"
export type { AssetRequest, ViewFrom } from "./claim.ts"

/** Connection-local authorization binding. Descriptive metadata never replaces it. */
export interface ViewItem extends ItemDescription { readonly from: ViewFrom }
export interface SettingsPart extends SettingsReview { readonly fields: readonly ManifestSetting[] }
/** Offset is the frame's starting byte, not its accepted end. IDs cannot be reused in an incarnation. */
export interface AssetAck { readonly kind: "asset-ack"; readonly id: number; readonly offset: number }
/** Data is canonical base64. Offsets and total are decoded byte counts, digest is the manifest file digest. */
export interface AssetFrame {
  readonly kind: "asset-frame"; readonly id: number; readonly offset: number
  readonly total: number; readonly digest: string; readonly data: string
}
/** Sent after the last acknowledgement and a final authority check. */
export interface AssetComplete { readonly kind: "asset-complete"; readonly id: number }
/** The stopped transfer's read, write and dispatched-frame custody have settled. */
export interface AssetAborted { readonly kind: "asset-aborted"; readonly id: number }
export type Topic =
  | { readonly part: "plugins" | "questions" | "commands" }
  | { readonly part: "permissions"; readonly plugin: string }
  | { readonly part: "settings"; readonly plugin: string; readonly owner: SettingsOwner }
  | { readonly part: "place"; readonly place: string }
  | { readonly part: "state"; readonly from: ViewFrom; readonly state: string; readonly key?: Json }

/** Explicit page allowlist: only implemented, actor-bound command ports. */
export interface PageRequests {
  readonly preview: { readonly source: string }
  readonly install: { readonly preview: string; readonly choice: "fresh" | "reuse" | "delete" }
  readonly update: { readonly preview: string }
  readonly previewRollback: { readonly plugin: string }
  readonly rollback: { readonly preview: string; readonly data: RollbackData }
  readonly previewRemoval: { readonly plugin: string }
  readonly remove: { readonly preview: string; readonly choice: "keep" | "delete" }
  readonly operation: { readonly plugin: string; readonly operation: string }
  readonly history: { readonly filter: HistoryFilter; readonly limit: number }
  readonly enable: { readonly plugin: string; readonly revision: number }
  readonly disable: { readonly plugin: string; readonly revision: number }
  readonly inspectChoice: { readonly target: string; readonly contribution?: string }
  readonly chooseReviewed: { readonly preview: string; readonly choice: "use" | "restore" }
  readonly choose: { readonly target: string; readonly contribution?: string }
  readonly order: { readonly target: string; readonly contributions: readonly string[] }
  readonly answer: { readonly question: { readonly id: string; readonly revision: number }; readonly answer: QuestionAnswer; readonly wider?: Wider }
  readonly allow: { readonly plugin: string; readonly grants: readonly Allowed[] }
  readonly revoke: { readonly plugin: string; readonly grants: readonly string[] }
  readonly trust: { readonly plugin: string; readonly on: boolean; readonly everyone?: true }
  readonly saveSettings: { readonly plugin: string; readonly edit: SettingsEdit }
  readonly callFrom: { readonly from: ViewFrom; readonly target: string; readonly input: Json; readonly open: readonly ObjectId[] }
  readonly runPrepared: { readonly prepared: Prepared; readonly open: readonly ObjectId[] }
  readonly arrange: { readonly place: string; readonly hidden: readonly string[]; readonly order: readonly string[] }
}
export interface PageAnswers {
  readonly preview: InstallPreview
  readonly install: OperationStatus
  readonly update: OperationStatus
  readonly previewRollback: RollbackPreview
  readonly rollback: OperationStatus
  readonly previewRemoval: RemovalPreview
  readonly remove: OperationStatus
  readonly operation: OperationStatus
  readonly history: ActivityPage
  readonly enable: Changed
  readonly disable: Changed
  readonly inspectChoice: ChoiceReview
  readonly chooseReviewed: Changed
  readonly choose: Changed
  readonly order: Changed
  readonly answer: void
  readonly allow: void
  readonly revoke: void
  readonly trust: void
  readonly saveSettings: void
  readonly callFrom: Json
  readonly runPrepared: Json
  readonly arrange: void
}
export type PageCommands = { readonly [K in keyof PageRequests]: (args: PageRequests[K]) => Promise<PageAnswers[K]> }
export type AskMessage = { readonly [K in keyof PageRequests]: { readonly kind: "ask"; readonly id: number; readonly command: K; readonly args: PageRequests[K] } }[keyof PageRequests]
export type ClientMessage =
  | { readonly kind: "hello"; readonly format: 1 }
  | { readonly kind: "watch"; readonly id: number; readonly topic: Topic }
  | AskMessage
  | AssetRequest | AssetAck
  | { readonly kind: "stop"; readonly id: number }
export type ServerMessage =
  | { readonly kind: "ready" }
  | { readonly kind: "refused-format"; readonly format: 1 }
  | { readonly kind: "value"; readonly id: number; readonly value: Json }
  | { readonly kind: "answer"; readonly id: number; readonly value: Json }
  | AssetFrame | AssetComplete | AssetAborted
  | { readonly kind: "refused"; readonly id: number; readonly code: string; readonly retry: "never" | "later" | "after-grant"; readonly detail?: Json }
export interface TopicValues {
  readonly plugins: readonly PluginView[]
  readonly questions: Questionnaire
  readonly commands: readonly ViewItem[]
  readonly place: readonly ViewItem[]
  readonly permissions: Permissions
  readonly settings: SettingsPart
  readonly state: { readonly value: Json; readonly drafts?: readonly DraftMatch[] }
}
