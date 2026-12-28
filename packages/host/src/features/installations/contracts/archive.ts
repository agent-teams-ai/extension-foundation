import type { Manifest } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { RevisionChanged, StorageFailed } from "./errors.ts"
import type { PluginKey } from "./installations.ts"

export interface ArchiveDeletionIntent {
  readonly operation: string; readonly at: number; readonly reason: "explicit" | "expired"
}
export interface Archived {
  readonly key: PluginKey; readonly version: string; readonly digest: string; readonly source: string; readonly data: string
  readonly generation: number; readonly removedAt: number; readonly installationId: string; readonly revision: number
  readonly deleting?: ArchiveDeletionIntent
  readonly expiresAt?: number
}
export interface Archive {
  readonly beginDelete: (key: PluginKey, request: { readonly installationId: string; readonly revision: number; readonly intent: ArchiveDeletionIntent }) => Effect.Effect<Archived, StorageFailed | RevisionChanged>
  /** Explicit area-open / daily sweep; never expires archives or removes user state. */
  readonly collectManifests: (area: string) => Effect.Effect<void, StorageFailed>
  readonly saveManifest: (area: string, digest: string, manifest: Manifest) => Effect.Effect<void, StorageFailed | RevisionChanged>
  readonly get: (key: PluginKey) => Effect.Effect<Archived | undefined, StorageFailed>
  readonly list: (area: string) => Effect.Effect<readonly Archived[], StorageFailed>
  readonly put: (value: Archived, expected: number | undefined) => Effect.Effect<void, StorageFailed | RevisionChanged>
  /** Removes the approved archive record; manifest collection is separate area maintenance. */
  readonly remove: (key: PluginKey, installationId: string, revision: number) => Effect.Effect<void, StorageFailed | RevisionChanged>
}
