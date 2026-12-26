import type { Json, ManifestSetting, Prepared } from "@extension-foundation/core"
import type { Allowed, Changed, ObjectId, Permissions, PluginView, Questionnaire, QuestionAnswer, Wider } from "../../commands/contracts/host.ts"
import type { ItemDescription } from "../../commands/contracts/view.ts"
import type { SettingsEdit, SettingsOwner, SettingsReview } from "../../settings/contracts/settings.ts"

/** Connection-local authorization binding. Descriptive metadata never replaces it. */
export interface ViewFrom { readonly reference: string }
export interface ViewItem extends ItemDescription { readonly from: ViewFrom }
export interface SettingsPart extends SettingsReview { readonly fields: readonly ManifestSetting[] }
export type Topic =
  | { readonly part: "plugins" | "questions" | "commands" }
  | { readonly part: "permissions"; readonly plugin: string }
  | { readonly part: "settings"; readonly plugin: string; readonly owner: SettingsOwner }
  | { readonly part: "place"; readonly place: string }
  | { readonly part: "state"; readonly from: ViewFrom; readonly state: string; readonly key?: Json }

/** Explicit page allowlist; unimplemented reviewed update/status operations are absent. */
export interface PageRequests {
  readonly enable: { readonly plugin: string; readonly revision: number }
  readonly disable: { readonly plugin: string; readonly revision: number }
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
  readonly enable: Changed
  readonly disable: Changed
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
  | { readonly kind: "stop"; readonly id: number }
export type ServerMessage =
  | { readonly kind: "ready" }
  | { readonly kind: "refused-format"; readonly format: 1 }
  | { readonly kind: "value"; readonly id: number; readonly value: Json }
  | { readonly kind: "answer"; readonly id: number; readonly value: Json }
  | { readonly kind: "refused"; readonly id: number; readonly code: string; readonly retry: "never" | "later" | "after-grant"; readonly detail?: Json }
export interface TopicValues {
  readonly plugins: readonly PluginView[]
  readonly questions: Questionnaire
  readonly commands: readonly ViewItem[]
  readonly place: readonly ViewItem[]
  readonly permissions: Permissions
  readonly settings: SettingsPart
  readonly state: { readonly value: Json }
}
