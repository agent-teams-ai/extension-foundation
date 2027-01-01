import type { Json, JsonSchema, ManifestView } from "@extension-foundation/core"

/** A single app-admitted opening; current must remain false after its owner revokes it. */
export interface ViewOpen { readonly place: string; readonly contribution: string; readonly target: string; readonly input: Json; readonly current: () => boolean; readonly signal: AbortSignal; readonly onRevoked: () => void }

/** Application-admitted ordinary field; a display hint, never call authority. */
export interface OrdinaryDraftField { readonly plugin: string; readonly state: string; readonly field: string }
/** Authorized description before a connection adds its ephemeral reference. */
export interface ItemDescription {
  readonly id: string
  readonly contribution: string
  readonly plugin: string
  readonly version: string
  readonly digest: string
  readonly pluginTitle: string
  readonly fields: { readonly [name: string]: Json }
  readonly uses: readonly string[]
  readonly input?: { readonly [field: string]: string }
  readonly views: readonly ManifestView[]
  readonly settings?: { readonly [name: string]: Json }
  readonly hidden?: true
  readonly form?: JsonSchema
}
