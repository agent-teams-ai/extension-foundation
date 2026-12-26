import type { Json, Manifest } from "@extension-foundation/core"
import type { Capabilities } from "../../access/contracts/capabilities.ts"
import type { Conflict, PlacedItem } from "../../actions/contracts/items.ts"
import type { DiagnosticEntry } from "../../diagnostics/contracts/entry.ts"
import type { PluginStorage } from "../../installations/contracts/storage.ts"
import type { PluginHistory } from "../../history/contracts/lines.ts"
import type { NeedProblem } from "../../names/contracts/names.ts"
import type { Rights } from "../../rights/contracts/rights.ts"
import type { SecretStore } from "../../settings/contracts/secrets.ts"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { PackageSource } from "../../packages/contracts/source.ts"
import type { PluginFiles } from "../../plugin-instance/contracts/files.ts"
import type { Relations } from "../../relation-graph/contracts/relations.ts"
import type { CleanupReport } from "../../running/contracts/report.ts"

export type { NeedProblem } from "../../names/contracts/names.ts"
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
  /** Who may do what: the rules of the application. `oneOwner` is the ready one. */
  readonly rights: Rights
  readonly history: PluginHistory
  /** Keeps the secrets of the plugins, encrypted. */
  readonly secrets: SecretStore
  /** `allow`: origins that may be local or plain HTTP. */
  readonly network?: { readonly allow: readonly string[] }
}

export interface Host {
  /** `id`: 1-200 characters without a lone surrogate. Resolves after the plugins of the area were started. */
  readonly area: (id: string) => Promise<Area>
  readonly close: () => Promise<CleanupReport>
}

export interface Area {
  readonly preview: (source: string) => Promise<InstallPreview>
  readonly install: (preview: InstallPreview, by: Subject) => Promise<Changed>
  readonly enable: (plugin: string, revision: number) => Promise<Changed>
  readonly disable: (plugin: string, revision: number) => Promise<Changed>
  readonly remove: (plugin: string, revision: number, data: "keep" | "delete") => Promise<Changed>
  readonly choose: (target: string, contribution: string | undefined) => Promise<Changed>
  readonly order: (target: string, contributions: readonly string[]) => Promise<Changed>
  readonly list: () => Promise<readonly PluginView[]>
  readonly items: (place: string) => readonly PlacedItem[]
  readonly call: (operation: string, input: Json, by: Subject, signal?: AbortSignal) => Promise<Json>
  readonly emit: (event: string, data: Json, options: { readonly eventId: string; readonly by: Subject }) => Promise<void>
  readonly relations: () => Promise<Relations>
  readonly diagnostics: () => Promise<readonly DiagnosticEntry[]>
}

export interface InstallPreview {
  readonly source: string
  readonly digest: string
  readonly manifest: Manifest
  readonly missing: readonly Missing[]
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
