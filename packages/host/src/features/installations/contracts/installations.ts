import type { Manifest } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { NotFound, RevisionChanged, StorageFailed } from "./errors.ts"
import type { Subject } from "./subject.ts"

export interface PluginKey { readonly area: string; readonly plugin: string }
export interface Installation {
  readonly key: PluginKey; readonly revision: number; readonly version: string; readonly digest: string
  readonly source: string; readonly enabled: boolean; readonly runsAs: Subject   // runsAs: who installed it; used for background work
}
export interface Choices { readonly revision: number; readonly picked: { readonly [target: string]: string }; readonly order: { readonly [target: string]: readonly string[] } }
export interface Installations {
  readonly get: (key: PluginKey) => Effect.Effect<Installation | undefined, StorageFailed>
  readonly list: (area: string) => Effect.Effect<{ readonly items: readonly Installation[]; readonly broken: readonly string[] }, StorageFailed>
  readonly manifest: (area: string, digest: string) => Effect.Effect<Manifest, StorageFailed | NotFound>
  readonly create: (value: Omit<Installation, "revision">, manifest: Manifest) => Effect.Effect<Installation, StorageFailed | RevisionChanged>
  readonly save: (value: Installation) => Effect.Effect<Installation, StorageFailed | RevisionChanged>      // expects value.revision
  readonly remove: (key: PluginKey, revision: number) => Effect.Effect<void, StorageFailed | RevisionChanged>
  readonly choices: (area: string) => Effect.Effect<Choices, StorageFailed>
  readonly saveChoices: (area: string, value: Choices) => Effect.Effect<Choices, StorageFailed | RevisionChanged>
}
