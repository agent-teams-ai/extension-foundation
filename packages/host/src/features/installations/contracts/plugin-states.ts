import type { Json } from "@extension-foundation/core"
import type { Effect, Scope } from "effect"
import type { InvalidValue, RevisionChanged, StateCorrupt, StorageFailed } from "./errors.ts"
import type { PluginKey } from "./installations.ts"
import type { ObjectId } from "./object.ts"
import type { Subject } from "./subject.ts"

/** Whose record it is and which item: the module works it out from `for`, `object` and `keep` of the manifest. */
export interface StateRef {
  readonly installation?: { readonly installationId: string; readonly generationId: string; readonly data: string }
  readonly key: PluginKey; readonly state: string; readonly subject: Subject; readonly itemKey?: Json }
export interface StateValue { readonly revision: number; readonly value: Json; readonly activity: string | undefined }
export interface PluginStates {
  readonly invalidate: (target: { readonly key: PluginKey; readonly installationId: string; readonly generationId: string; readonly data: string }) => Effect.Effect<void>
  readonly resolve: (ref: StateRef) => Effect.Effect<{ readonly ref: StateRef & { readonly installation: { readonly installationId: string; readonly generationId: string; readonly data: string } }; readonly object?: ObjectId }, StorageFailed | InvalidValue>
  readonly read: (ref: StateRef) => Effect.Effect<StateValue, StorageFailed | InvalidValue | StateCorrupt>
  readonly write: (ref: StateRef, change: { readonly value: Json; readonly activity: string; readonly expected?: number; readonly authorize?: () => Effect.Effect<void, StorageFailed | InvalidValue> }) => Effect.Effect<StateValue, StorageFailed | InvalidValue | RevisionChanged>
  readonly watch: (ref: StateRef, listener: () => void) => Effect.Effect<{ readonly read: () => StateValue }, StorageFailed | InvalidValue, Scope.Scope>
  readonly removeAll: (key: PluginKey, approval?: { readonly installationId: string; readonly archiveRevision?: number }) => Effect.Effect<void, StorageFailed>
  /** The object a state belongs to; only for a state `for: "object"`. */
  readonly objectOf: (ref: StateRef) => Effect.Effect<ObjectId | undefined, StorageFailed | InvalidValue>
  /** The application renamed the object, or removed it (`undefined`). */
  readonly moveObject: (area: string, from: ObjectId, to: ObjectId | undefined) => Effect.Effect<void, StorageFailed>
}
