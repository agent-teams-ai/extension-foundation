import type { Json, Manifest } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { Failure } from "./failures.ts"
import type { Choices, PluginKey, Subject } from "./records.ts"
import type { ActivePlugin } from "./runtime.ts"

export interface Problem {
  readonly code: "need-without-object" | "open-capability" | "bad-limit" | "bad-on" | "read-only" | "name-taken" | "incompatible-target"
  readonly at: string
  readonly need: string
}
export interface Names {
  readonly current: (manifests: readonly Manifest[]) => {
    readonly manifests: readonly Manifest[]
    readonly rename: (id: string) => string
  }
  readonly check: (area: string, manifest: Manifest, active: readonly Manifest[]) => readonly Problem[]
}

/** What this layer reads of a permission item. */
export interface Item {
  readonly kind: string
  readonly contribution?: string
  readonly target?: string
  readonly only?: Json
  readonly reads?: readonly string[]
  readonly sends?: readonly string[]
}
export interface Summary<Entry extends Item> {
  readonly of: (active: readonly ActivePlugin[], choices: Choices) => ReadonlyMap<string, readonly Entry[]>
}
export interface Flow {
  readonly target: string
  readonly reads: readonly string[]
  readonly sends: readonly string[]
}
export interface Access {
  readonly setFlows: (area: string, flows: ReadonlyMap<string, readonly Flow[]>) => Effect.Effect<void>
}

export interface ObjectId {
  readonly type: string
  readonly id: readonly string[]
}
export interface Grant {
  readonly id: string
  readonly contribution: string
  readonly target: string
  readonly object: ObjectId | "every"
  readonly for: string
  readonly answer: "yes" | "no"
  readonly lasts: "once" | "session" | "always"
  readonly limit?: Json
  readonly reads?: readonly string[]
  readonly sends?: readonly string[]
  readonly takesPart?: true
  readonly by: Subject
  readonly at: number
}
export interface Grants<Held extends Grant> {
  readonly of: (key: PluginKey) => Effect.Effect<{ readonly grants: readonly Held[]; readonly trusted: readonly string[] }, Failure>
  readonly add: (key: PluginKey, grants: readonly Grant[], origin: "claim" | "direct") => Effect.Effect<void, Failure>
  readonly revoke: (key: PluginKey, ids: readonly string[]) => Effect.Effect<void, Failure>
  readonly trust: (key: PluginKey, whom: string, on: boolean) => Effect.Effect<void, Failure>
  readonly removeAll: (key: PluginKey) => Effect.Effect<void, Failure>
  readonly moveObject: (area: string, from: ObjectId, to: ObjectId | undefined) => Effect.Effect<void, Failure>
}

export interface Question {
  readonly id: string
  readonly revision: number
  readonly for: string
}
export type Answer = "once" | "session" | "always" | "no" | "closed"
export interface Given {
  readonly id: string
  readonly revision: number
  readonly answer: Answer
  readonly object?: ObjectId | "every"
  readonly everyone?: true
  readonly by: Subject
}
export interface Questions<Open extends Question> {
  readonly list: (area: string) => Effect.Effect<{ readonly items: readonly Open[]; readonly limited: readonly string[] }, Failure>
  readonly answer: (area: string, given: Given) => Effect.Effect<void, Failure>
  readonly removeAll: (key: PluginKey) => Effect.Effect<void, Failure>
  readonly moveObject: (area: string, from: ObjectId, to: ObjectId | undefined) => Effect.Effect<void, Failure>
}

export interface Rights {
  readonly may: (
    subject: Subject,
    area: string,
    questions: readonly { readonly action: string; readonly effect: "change" }[],
  ) => Promise<readonly boolean[]>
}

export type Values = { readonly [name: string]: Json }
export interface Settings {
  readonly saveAdmitted: (key: PluginKey, subject: Subject, write: { readonly values: Values; readonly shown?: { readonly [secret: string]: readonly string[] }; readonly installationId: string; readonly installationRevision: number }, authorize: () => Promise<boolean>) => Effect.Effect<void, Failure>
  readonly read: (key: PluginKey, subject: Subject) => Effect.Effect<Values, Failure>
  readonly save: (key: PluginKey, subject: Subject, values: Values, shown?: { readonly [secret: string]: readonly string[] }) => Effect.Effect<void, Failure>
  readonly removeAll: (key: PluginKey, what: "secrets" | "all") => Effect.Effect<void, Failure>
}

export interface Decided {
  readonly area: string
  readonly plugin: string
  readonly by: Subject
  readonly what: string
  readonly target?: string
  readonly objects: readonly ObjectId[]
}
export interface Activities<Entry> {
  readonly decided: (line: Decided) => Effect.Effect<void, Failure>
  readonly activities: (
    filter: { readonly area: string; readonly plugin?: string; readonly object?: ObjectId; readonly before?: number; readonly cursor?: { readonly scope: string; readonly at: number; readonly id: string } },
    limit: number,
  ) => Effect.Effect<{ readonly activities: readonly Entry[]; readonly next?: { readonly scope: string; readonly at: number; readonly id: string }; readonly partial: boolean }, Failure>
}

/** The neighbours of the commands that are about who may do what. */
export interface Permissions<Held extends Grant = Grant, Open extends Question = Question, Entry = unknown> {
  readonly grants: Grants<Held>
  readonly questions: Questions<Open>
  readonly history: Activities<Entry>
  readonly rights: Rights
  readonly settings: Settings
}
