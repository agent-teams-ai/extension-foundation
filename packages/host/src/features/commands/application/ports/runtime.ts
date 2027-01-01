import type { Json, Manifest } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Failure } from "./failures.ts"
import type { Access, Item, Names, Summary } from "./permissions.ts"
import type { Choices, Installation, PluginKey, Subject } from "./records.ts"

export interface Cause {
  readonly activity: string
  readonly root: string
  readonly depth: number
  readonly deadline: number
  readonly subject: Subject
  /** Objects open on the screen; only from the entry point. */
  readonly open?: readonly { readonly type: string; readonly id: readonly string[] }[]
}
export interface Report {
  readonly complete: boolean
  readonly settled: boolean
  readonly debts: readonly unknown[]
}
export interface Running<Ports> {
  readonly start: (value: Installation, manifest: Manifest, ports: Ports) => Effect.Effect<void, Failure>
  readonly stop: (key: PluginKey) => Effect.Effect<Report>
}
export interface ActivePlugin {
  readonly installation: Installation
  readonly manifest: Manifest
}
export interface Conflict {
  readonly target: string
  readonly field?: string
  readonly contributions: readonly string[]
}
export interface PlacedItem {
  readonly id: string
  readonly contribution: string
  readonly plugin: string
  readonly fields: { readonly [name: string]: Json }
}
export interface Actions {
  readonly replacementEligible: (area: string, active: readonly ActivePlugin[], target: string, contribution: string) => boolean
  readonly close: Effect.Effect<Report>
  /** Builds one candidate and revokes superseded admissions before publication can await. */
  readonly prepare: (area: string, active: readonly ActivePlugin[], choices: Choices, idle: ReadonlySet<string>) => {
    readonly publish: Effect.Effect<readonly Conflict[]>
  }
  /** Resumes delivery only after the area change permit was released. */
  readonly resume: (area: string) => Effect.Effect<void>
  readonly items: (area: string, place: string) => readonly PlacedItem[]
  readonly emit: (area: string, event: { readonly name: string; readonly id: string; readonly data: Json }, cause: Cause) => Effect.Effect<void, Failure>
}
export interface Calls {
  readonly call: (request: {
    readonly area: string
    readonly target: string
    readonly input: Json
    readonly cause: Cause
  }, expected?: { readonly input: string; readonly output: string }) => Effect.Effect<Json, Failure>
}
export interface RelationGraph<Relations> {
  readonly build: (active: readonly ActivePlugin[], choices: Choices) => Effect.Effect<Relations>
}
export interface Diagnostics<Entry> {
  readonly record: (area: string, entry: {
    readonly code: string
    readonly activity: string
    readonly detail?: Json
  }) => Effect.Effect<void>
  readonly list: (area: string) => Effect.Effect<readonly Entry[]>
}

/** Everything a command works with. */
export interface Neighbours<Ports, Relations, Entry> {
  readonly running: Running<Ports>
  /** The ports the plugin instances of one area get; `rename` gives the current name of what plugin code calls. */
  readonly portsOf: (area: string, rename: (id: string) => string) => Ports
  readonly names: Names
  readonly summary: Summary<Item>
  readonly access: Access
  readonly actions: Actions
  readonly calls: Calls
  readonly relations: RelationGraph<Relations>
  readonly diagnostics: Diagnostics<Entry>
}
