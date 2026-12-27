import type { Json, JsonSchema, ManifestView } from "@extension-foundation/core"
import type { Effect, Scope } from "effect"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { ObjectId } from "../../installations/contracts/object.ts"
import type { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { CommandFailure } from "./commands.ts"

/** Host-internal source, resolved only from a connection-local reference. Never a page argument. */
export interface ResolvedSource {
  readonly installationId: string
  readonly generationId: string
  readonly contribution: string
  readonly plugin: string
  readonly area: string
}
/** An authorized contribution description before a connection adds its ephemeral reference. */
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
export interface AuthorizedItem extends ItemDescription { readonly source: ResolvedSource }
/** V2 implements this extension before composition exposes it. There are no callable S8 stubs. */
export interface ViewCommands {
  readonly changes: (listener: () => void) => Effect.Effect<void, never, Scope.Scope>
  readonly viewItems: (place: string, by: Subject) => Effect.Effect<readonly AuthorizedItem[], CommandFailure>
  readonly callFrom: (from: ResolvedSource, target: string, request: { readonly input: Json; readonly open: readonly ObjectId[] }, by: Subject) => Effect.Effect<Json, CallFailed>
  readonly watchState: (from: ResolvedSource, wanted: { readonly state: string; readonly itemKey?: Json }, by: Subject, listener: (value: Json) => void) => Effect.Effect<void, CallFailed, Scope.Scope>
}
