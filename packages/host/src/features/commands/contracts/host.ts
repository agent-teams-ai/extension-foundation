export interface ChoiceReview { readonly target: string; readonly contribution?: string; readonly selected?: string; readonly preview: string; readonly expiresAt: number; readonly sources: readonly { readonly plugin: string; readonly digest: string }[]; readonly choices: readonly ("use" | "restore")[] }
import type { ApplicationCollection } from "../../actions/collection.ts"
import type { OperationStatus } from "./operation.ts"
import type { RollbackData } from "./version-choice.ts"
export type { RollbackData } from "./version-choice.ts"
import type { DefinedCallable, In, Out, DataPlan, Json, Manifest } from "@extension-foundation/core"
import type { Capabilities } from "../../access/contracts/capabilities.ts"
import type { Conflict, PlacedItem } from "../../actions/contracts/items.ts"
import type { DiagnosticEntry } from "../../diagnostics/contracts/entry.ts"
import type { PluginStorage } from "../../installations/contracts/storage.ts"
import type { ActivityCursor, ActivityPage, PluginHistory } from "../../history/contracts/lines.ts"
import type { NeedProblem } from "../../names/contracts/names.ts"
import type { Grant } from "../../grants/contracts/grant.ts"
import type { ObjectId } from "../../installations/contracts/object.ts"
import type { PermissionItem } from "../../permission-summary/contracts/items.ts"
import type { Answer, Question } from "../../questions/contracts/question.ts"
import type { Rights } from "../../rights/contracts/rights.ts"
import type { SecretStore, ShownOrigins } from "../../settings/contracts/secrets.ts"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { PackageSource } from "../../packages/contracts/source.ts"
import type { PluginFiles } from "../../plugin-instance/contracts/files.ts"
import type { Relations } from "../../relation-graph/contracts/relations.ts"
import type { CleanupReport } from "../../running/contracts/report.ts"
import type { Connection, ConnectionDisplayPolicy } from "./connection.ts"
export type { Connection, ConnectionDisplayPolicy } from "./connection.ts"

export type { ChangeAction, OperationStatus } from "./operation.ts"

export type { NeedProblem } from "../../names/contracts/names.ts"
export type { Grant } from "../../grants/contracts/grant.ts"
export type { Activity, ActivityCursor, ActivityPage } from "../../history/contracts/lines.ts"
export type { ObjectId } from "../../installations/contracts/object.ts"
export type { PermissionItem } from "../../permission-summary/contracts/items.ts"
export type { Answer as QuestionAnswer, Question } from "../../questions/contracts/question.ts"
export type { Conflict, PlacedItem } from "../../actions/contracts/items.ts"
export type { DiagnosticEntry } from "../../diagnostics/contracts/entry.ts"
export type { Answer, GraphLink, GraphNode, LinkKind, NodeKind, Relations } from "../../relation-graph/contracts/relations.ts"
export type { CleanupReport } from "../../running/contracts/report.ts"

export interface HostOptions {
  readonly storage: PluginStorage
  readonly files: PluginFiles
  readonly capabilities: Capabilities
  /** `file:` and `npm:` are built in. */
  readonly sources?: readonly PackageSource[]
  /** Events of the application: values made by `defineEvent`. */
  readonly events?: readonly object[]
  readonly applicationCollections?: readonly ApplicationCollection[]
  /** Who may do what: the rules of the application. `oneOwner` is the ready one. */
  readonly rights: Rights
  readonly history: PluginHistory
  /** Keeps the secrets of the plugins, encrypted. */
  readonly secrets: SecretStore
  /** `allow`: origins that may be local or plain HTTP. */
  readonly network?: { readonly allow: readonly string[] }
}

export interface Host<Display extends ConnectionDisplayPolicy = ConnectionDisplayPolicy> {
  /** `id`: 1-200 characters without a lone surrogate. Resolves after the plugins of the area were started. */
  readonly area: (id: string) => Promise<Area<Display>>
  readonly close: () => Promise<CleanupReport>
}

export interface Questionnaire {
  readonly items: readonly Question[]
  readonly limited: readonly string[]
}
export interface Permissions {
  readonly items: readonly PermissionItem[]
  readonly grants: readonly Grant[]
  readonly trusted: readonly string[]
}
export interface Allowed {
  readonly contribution: string
  readonly target: string
  readonly object: ObjectId | "every"
  readonly lasts: "session" | "always"
  readonly everyone?: true
}
/** What an answer covers beyond the items of the question. */
export interface Wider {
  readonly object?: ObjectId | "every"
  readonly everyone?: true
}
export interface HistoryFilter {
  readonly plugin?: string
  readonly object?: ObjectId
  readonly before?: number
  readonly cursor?: ActivityCursor
}
export interface CallOptions {
  readonly signal?: AbortSignal
  /** Objects open on the screen. */
  readonly open?: readonly ObjectId[]
}

/** Every command that changes something takes the person or agent who asks as its last argument. */
export interface Area<Display extends ConnectionDisplayPolicy = ConnectionDisplayPolicy> {
  readonly connect: (by: Subject, send: (text: string) => void, display?: Display) => Promise<Connection>
  /** Reads the original accepted change. An operation ID itself grants no authority. */
  readonly operation: (plugin: string, operation: string, by: Subject) => Promise<OperationStatus>
  readonly preview: (source: string, by: Subject) => Promise<InstallPreview>
  readonly install: (preview: string, by: Subject, choice?: "fresh" | "reuse" | "delete") => Promise<OperationStatus>
  readonly update: (preview: string, by: Subject) => Promise<OperationStatus>
  readonly previewRollback: (plugin: string, by: Subject) => Promise<RollbackPreview>
  readonly rollback: (preview: string, by: Subject, data?: RollbackData) => Promise<OperationStatus>
  readonly enable: (plugin: string, revision: number, by: Subject) => Promise<Changed>
  readonly disable: (plugin: string, revision: number, by: Subject) => Promise<Changed>
  readonly previewRemoval: (plugin: string, by: Subject) => Promise<RemovalPreview>
  readonly remove: (preview: string, by: Subject, choice?: "keep" | "delete") => Promise<OperationStatus>
  readonly inspectChoice: (target: string, contribution: string | undefined, by: Subject) => Promise<ChoiceReview>
  readonly chooseReviewed: (preview: string, choice: "use" | "restore", by: Subject) => Promise<Changed>
  readonly choose: (target: string, contribution: string | undefined, by: Subject) => Promise<Changed>
  readonly order: (target: string, contributions: readonly string[], by: Subject) => Promise<Changed>
  readonly list: () => Promise<readonly PluginView[]>
  /** Report only: newer versions found in each installed plugin's source; never updates. */
  readonly newerVersions: () => Promise<NewerVersionsReport>
  readonly items: (place: string) => readonly PlacedItem[]
  readonly call: (operation: string, input: Json, by: Subject, options?: CallOptions) => Promise<Json>
  readonly callTyped: <O extends DefinedCallable>(operation: O, input: In<O>, by: Subject, options?: CallOptions) => Promise<Out<O>>
  readonly emit: (event: string, data: Json, options: { readonly eventId: string; readonly by: Subject }) => Promise<void>
  readonly relations: () => Promise<Relations>
  readonly diagnostics: () => Promise<readonly DiagnosticEntry[]>
  /** The questions of `by`, and for who manages the area those for managers. */
  readonly questions: (by: Subject) => Promise<Questionnaire>
  /** Answering for managers requires explicit `everyone: true`. Only close needs no audience. */
  readonly answer: (
    question: { readonly id: string; readonly revision: number },
    answer: Answer,
    by: Subject,
    wider?: Wider,
  ) => Promise<void>
  readonly permissions: (plugin: string, by: Subject) => Promise<Permissions>
  readonly allow: (plugin: string, grants: readonly Allowed[], by: Subject) => Promise<void>
  readonly revoke: (plugin: string, grants: readonly string[], by: Subject) => Promise<void>
  readonly trust: (plugin: string, on: boolean, by: Subject, everyone?: true) => Promise<void>
  readonly settings: (plugin: string, by: Subject) => Promise<{ readonly [name: string]: Json }>
  /** `shown`: for every entered secret the origins the person saw; without them the secret is refused. */
  readonly saveSettings: (
    plugin: string,
    values: { readonly [name: string]: Json },
    by: Subject,
    shown?: ShownOrigins,
  ) => Promise<void>
  readonly history: (filter: HistoryFilter, limit: number, by: Subject) => Promise<ActivityPage>
  /** The application removed an object: what plugins and persons stored about it goes. Repeating is allowed. */
  readonly objectRemoved: (object: ObjectId) => Promise<void>
  readonly objectRenamed: (from: ObjectId, to: ObjectId) => Promise<void>
}

export interface RemovalPreview {
  readonly preview: string; readonly operation: string; readonly expiresAt: number
  readonly plugin: string; readonly version: string; readonly choices: readonly ("keep" | "delete")[]
  readonly waits: readonly { readonly plugin: string; readonly because: Because }[]
  readonly keeps: readonly ("ordinary-data" | "settings")[]
  readonly alwaysRemoves: readonly ("tokens" | "grants")[]
}
export interface UpdatePreview {
  readonly from: string
  readonly downgrade: boolean
  readonly data: DataPlan
  readonly grown: readonly { readonly plugin: string; readonly items: readonly PermissionItem[] }[]
  readonly affected: readonly { readonly plugin: string; readonly contribution: string; readonly target: string; readonly reason: "removed" | "changed" }[]
  readonly waits: readonly { readonly plugin: string; readonly because: Because }[]
}
export interface RollbackPreview extends Omit<InstallPreview, "choices" | "update"> {
  readonly choices: readonly RollbackData[]
  readonly rollback: {
    readonly from: string; readonly to: string; readonly updatedAt: number; readonly choices: readonly RollbackData[]
    readonly oneWay: readonly { readonly state: string; readonly name: string }[]
    readonly drops: readonly string[]
    readonly affected: UpdatePreview["affected"]
  }
}
export interface InstallPreview {
  readonly reuse?: {
    readonly version: string; readonly removedAt: number; readonly expiresAt?: number; readonly data: DataPlan
    readonly transfers: readonly ("ordinary-data" | "settings")[]
    readonly clears: readonly ("old-namespace" | "tokens" | "grants")[]
  }
  readonly update?: UpdatePreview
  readonly preview: string
  readonly operation: string
  readonly expiresAt: number
  readonly choices: readonly ("fresh" | "reuse" | "delete" | "update")[]
  readonly grown: readonly { readonly plugin: string; readonly items: readonly PermissionItem[] }[]
  readonly waits: readonly { readonly plugin: string; readonly because: Because }[]
  readonly source: string
  readonly digest: string
  readonly manifest: Manifest
  readonly missing: readonly Missing[]
  /** Not empty: `install` refuses with `need-problems`. */
  readonly problems: readonly NeedProblem[]
  /** What the plugin asks for, to show before it is installed. */
  readonly permissions: readonly PermissionItem[]
  readonly replaces?: { readonly version: string; readonly revision: number }
}
export interface Missing {
  readonly kind: "plugin" | "capability"
  readonly id: string
  readonly reason: "absent" | "incompatible"
  readonly optional: boolean
}
/** `plugin` is the root cause; for a cycle, the smallest id of the cycle. */
export interface Because {
  readonly reason: "missing" | "disabled" | "incompatible" | "failed" | "cycle" | "broken"
  readonly plugin: string
}
export interface NewerVersion {
  readonly plugin: string
  readonly version: string
  readonly source: string
  readonly at: number
}
export interface NewerVersionsReport {
  readonly items: readonly NewerVersion[]
  readonly failed: readonly string[]
}
export interface PluginView {
  readonly plugin: string
  readonly version: string
  readonly revision: number
  readonly enabled: boolean
  readonly status: "running" | "failed" | "waiting" | "disabled" | "broken"
  /** Absent only for `running`. */
  readonly because?: Because
  /** What its needs miss by the current capabilities; the calls that miss it are refused. */
  readonly problems: readonly NeedProblem[]
}
export interface Changed {
  readonly started: readonly string[]
  readonly stopped: readonly string[]
  readonly waiting: readonly { readonly plugin: string; readonly because: Because }[]
  readonly conflicts: readonly Conflict[]
}
