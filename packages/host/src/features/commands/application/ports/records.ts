import type { Json, Manifest } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Failure, MissingFailure, StorageFailure } from "./failures.ts"

export interface Subject {
  readonly kind: "person" | "agent" | "service"
  readonly id: string
  readonly for?: string
}
export interface PluginKey {
  readonly area: string
  readonly plugin: string
}
export interface Installation {
  readonly key: PluginKey
  readonly revision: number
  readonly version: string
  readonly digest: string
  readonly source: string
  readonly enabled: boolean
  readonly runsAs: Subject
}
export interface Choices {
  readonly revision: number
  readonly picked: { readonly [target: string]: string }
  readonly order: { readonly [target: string]: readonly string[] }
}
export interface Installations {
  readonly get: (key: PluginKey) => Effect.Effect<Installation | undefined, Failure>
  readonly list: (area: string) => Effect.Effect<{ readonly items: readonly Installation[]; readonly broken: readonly string[] }, Failure>
  readonly manifest: (area: string, digest: string) => Effect.Effect<Manifest, StorageFailure | MissingFailure>
  readonly create: (value: Omit<Installation, "revision">, manifest: Manifest) => Effect.Effect<Installation, Failure>
  readonly save: (value: Installation) => Effect.Effect<Installation, Failure>
  readonly remove: (key: PluginKey, revision: number) => Effect.Effect<void, Failure>
  readonly choices: (area: string) => Effect.Effect<Choices, Failure>
  readonly saveChoices: (area: string, value: Choices) => Effect.Effect<Choices, Failure>
}
export interface PluginData {
  readonly removeAll: (key: PluginKey) => Effect.Effect<void, Failure>
  readonly moveObject: (
    area: string,
    from: { readonly type: string; readonly id: readonly string[] },
    to: { readonly type: string; readonly id: readonly string[] } | undefined,
  ) => Effect.Effect<void, Failure>
}
export interface Files {
  readonly put: (digest: string, files: ReadonlyMap<string, Uint8Array>) => Promise<void>
}
export interface Opened {
  readonly digest: string
  readonly manifest: Manifest
  readonly files: ReadonlyMap<string, Uint8Array>
}
export interface Packages {
  readonly open: (source: string, signal: AbortSignal) => Effect.Effect<Opened, Failure>
}
export interface Capabilities {
  readonly list: () => readonly {
    readonly id: string
    readonly contract: string
    /** A group: the capabilities a grant for it is made of. */
    readonly parts?: readonly string[]
  }[]
}
export type Payload = Json
