import type { ReviewAccess } from "./review-access.ts"
import type { OperationStatus } from "./operation.ts"
import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { InvalidValue, NotFound, RevisionChanged, StorageFailed } from "../../installations/contracts/errors.ts"
import type { PackageRefused } from "../../packages/contracts/errors.ts"
import type { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { HostError } from "./host-error.ts"
import type {
  ActivityPage, Allowed, CallOptions, Changed, CleanupReport, DiagnosticEntry, HistoryFilter, InstallPreview, ObjectId,
  Permissions, PlacedItem, PluginView, Questionnaire, QuestionAnswer as Answer, Relations, RemovalPreview, RollbackData, RollbackPreview, Wider,
} from "./host.ts"
import type { ViewCommands, SettingsPart } from "./view.ts"
import type { SettingsEdit, SettingsOwner } from "../../settings/contracts/settings.ts"
import type { ShownOrigins } from "../../settings/contracts/secrets.ts"

export type CommandFailure =
  | StorageFailed | RevisionChanged | NotFound | InvalidValue | PackageRefused | CallFailed | HostError

type Outcome<A> = Effect.Effect<A, CommandFailure>

export interface ChoiceSnapshot { readonly target: string; readonly contribution?: string; readonly selected?: string; readonly revision: number; readonly slots: readonly { readonly plugin: string; readonly condition: string; readonly installationId: string; readonly generationId: string; readonly headRevision: string; readonly digest: string }[] }

export interface ChoiceReview { readonly target: string; readonly contribution?: string; readonly selected?: string; readonly preview: string; readonly expiresAt: number; readonly sources: readonly { readonly plugin: string; readonly digest: string }[]; readonly choices: readonly ("use" | "restore")[] }

export interface AreaCommands {
  readonly inspectChoice: (target: string, contribution: string | undefined, by: Subject, access: ReviewAccess) => Outcome<ChoiceReview>
  readonly chooseReviewed: (preview: string, choice: "use" | "restore", by: Subject, access: ReviewAccess) => Outcome<Changed>
  readonly readSettings: (plugin: string, owner: SettingsOwner, by: Subject) => Outcome<SettingsPart>
  readonly saveSettingsReviewed: (plugin: string, edit: SettingsEdit, by: Subject) => Outcome<void>
  readonly operation: (plugin: string, operation: string, by: Subject) => Outcome<OperationStatus>
  readonly closeReviews: (connection: string) => void
  readonly preview: (source: string, by: Subject, access: ReviewAccess) => Outcome<InstallPreview>
  readonly install: (preview: string, by: Subject, choice: "fresh" | "reuse" | "delete", access: ReviewAccess) => Outcome<OperationStatus>
  readonly update: (preview: string, by: Subject, access: ReviewAccess) => Outcome<OperationStatus>
  readonly previewRollback: (plugin: string, by: Subject, access: ReviewAccess) => Outcome<RollbackPreview>
  readonly rollback: (preview: string, by: Subject, data: RollbackData, access: ReviewAccess) => Outcome<OperationStatus>
  readonly enable: (plugin: string, revision: number, by: Subject) => Outcome<Changed>
  readonly disable: (plugin: string, revision: number, by: Subject) => Outcome<Changed>
  readonly previewRemoval: (plugin: string, by: Subject, access: ReviewAccess) => Outcome<RemovalPreview>
  readonly remove: (preview: string, by: Subject, choice: "keep" | "delete", access: ReviewAccess) => Outcome<OperationStatus>
  readonly choose: (target: string, contribution: string | undefined, by: Subject) => Outcome<Changed>
  readonly order: (target: string, contributions: readonly string[], by: Subject) => Outcome<Changed>
  readonly list: () => Outcome<readonly PluginView[]>
  readonly items: (place: string) => readonly PlacedItem[]
  readonly call: (operation: string, input: Json, by: Subject, open?: CallOptions["open"], expected?: { readonly input: string; readonly output: string }) => Outcome<Json>
  readonly emit: (event: string, data: Json, options: { readonly eventId: string; readonly by: Subject }) => Outcome<void>
  readonly relations: () => Outcome<Relations>
  readonly diagnostics: () => Outcome<readonly DiagnosticEntry[]>
  readonly questions: (by: Subject) => Outcome<Questionnaire>
  readonly answer: (
    question: { readonly id: string; readonly revision: number },
    answer: Answer,
    by: Subject,
    wider?: Wider,
  ) => Outcome<void>
  readonly permissions: (plugin: string, by: Subject) => Outcome<Permissions>
  readonly allow: (plugin: string, grants: readonly Allowed[], by: Subject) => Outcome<void>
  readonly revoke: (plugin: string, grants: readonly string[], by: Subject) => Outcome<void>
  readonly trust: (plugin: string, on: boolean, by: Subject, everyone?: true) => Outcome<void>
  readonly settings: (plugin: string, by: Subject) => Outcome<{ readonly [name: string]: Json }>
  readonly saveSettings: (
    plugin: string,
    values: { readonly [name: string]: Json },
    by: Subject,
    shown?: ShownOrigins,
  ) => Outcome<void>
  readonly history: (filter: HistoryFilter, limit: number, by: Subject) => Outcome<ActivityPage>
  readonly objectRemoved: (object: ObjectId) => Outcome<void>
  readonly objectRenamed: (from: ObjectId, to: ObjectId) => Outcome<void>
}

export interface Commands {
  readonly area: (id: string) => Outcome<AreaCommands & ViewCommands>
  /** Waits for the running commands and stops every plugin. */
  readonly close: Effect.Effect<CleanupReport>
  readonly closed: () => boolean
}
