import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { InvalidValue, NotFound, RevisionChanged, StorageFailed } from "../../installations/contracts/errors.ts"
import type { PackageRefused } from "../../packages/contracts/errors.ts"
import type { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { HostError } from "./host-error.ts"
import type { Changed, CleanupReport, DiagnosticEntry, InstallPreview, PlacedItem, PluginView, Relations } from "./host.ts"

export type CommandFailure =
  | StorageFailed | RevisionChanged | NotFound | InvalidValue | PackageRefused | CallFailed | HostError

type Outcome<A> = Effect.Effect<A, CommandFailure>

export interface AreaCommands {
  readonly preview: (source: string) => Outcome<InstallPreview>
  readonly install: (preview: InstallPreview, by: Subject) => Outcome<Changed>
  readonly enable: (plugin: string, revision: number) => Outcome<Changed>
  readonly disable: (plugin: string, revision: number) => Outcome<Changed>
  readonly remove: (plugin: string, revision: number, data: "keep" | "delete") => Outcome<Changed>
  readonly choose: (target: string, contribution: string | undefined) => Outcome<Changed>
  readonly order: (target: string, contributions: readonly string[]) => Outcome<Changed>
  readonly list: () => Outcome<readonly PluginView[]>
  readonly items: (place: string) => readonly PlacedItem[]
  readonly call: (operation: string, input: Json, by: Subject) => Outcome<Json>
  readonly emit: (event: string, data: Json, options: { readonly eventId: string; readonly by: Subject }) => Outcome<void>
  readonly relations: () => Outcome<Relations>
  readonly diagnostics: () => Outcome<readonly DiagnosticEntry[]>
}

export interface Commands {
  readonly area: (id: string) => Outcome<AreaCommands>
  /** Waits for the running commands and stops every plugin. */
  readonly close: Effect.Effect<CleanupReport>
  readonly closed: () => boolean
}
