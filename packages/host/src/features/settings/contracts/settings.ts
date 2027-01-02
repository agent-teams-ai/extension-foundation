import type { Json } from "@extension-foundation/core"
import type { Effect } from "effect"
import type { InvalidValue, StorageFailed } from "../../installations/contracts/errors.ts"
import type { PluginKey } from "../../installations/contracts/installations.ts"
import type { Subject } from "../../installations/contracts/subject.ts"

import type { SettingsEdit, SettingsOwner, SettingsReview, SettingsWrite } from "./review.ts"
import type { RejectedCleanupWitness } from "../../installations/contracts/state-sets.ts"
import type { SettingsReuse, SettingsReuseFacts } from "./reuse.ts"
export type { SettingsReuse, SettingsReuseFacts } from "./reuse.ts"
import type { ShownOrigins } from "./secrets.ts"

export type { SettingsEdit, SettingsWrite, SettingsExpected, SettingsOwner, SettingsReview, SettingsRevision } from "./review.ts"

export type { SecretStore, ShownOrigins } from "./secrets.ts"

/** Plugin/runtime consumers require the captured identity in their narrower input port. */
export interface SettingsKey extends PluginKey { readonly installationId?: string }

export interface PluginSettings {
  /** Borrowed from the one canonical D2 cleanup callback; never acknowledges or reacquires custody. */
  readonly discardReuse: (witness: RejectedCleanupWitness) => Effect.Effect<void, StorageFailed>
  readonly reuse: (key: PluginKey, request: SettingsReuse, authorize: (facts: SettingsReuseFacts) => Promise<boolean>) => Effect.Effect<void, StorageFailed | InvalidValue>
  readonly saveAdmitted: (key: PluginKey, subject: Subject, write: SettingsWrite, authorize: () => Promise<boolean>) => Effect.Effect<void, StorageFailed | InvalidValue>
  readonly retire: (key: PluginKey, request: { readonly installationId: string; readonly what: "secrets" | "all" }) => Effect.Effect<void, StorageFailed>
  /** Management only: a single-owner form, bound to its installation and authoritative revisions. */
  readonly review: (key: PluginKey, subject: Subject, owner: SettingsOwner) => Effect.Effect<SettingsReview, StorageFailed | InvalidValue>
  /** The management route checks the returned expected fact before intent, put or publication. */
  readonly saveReviewed: (key: PluginKey, subject: Subject, edit: SettingsEdit) => Effect.Effect<void, StorageFailed | InvalidValue>
  readonly read: (key: SettingsKey, subject: Subject) => Effect.Effect<{ readonly [name: string]: Json }, StorageFailed | InvalidValue>   // a secret is { secret: true, name }
  /**
   * Saves only for a person. A field with `for: "everyone"` changes what all of the area read: this module does not
   * know rights, so the caller refuses such a field unless the person may manage the area (`host/manage`).
   * A save changes one owner only. Mixed personal and shared changes are refused before effects.
   * `shown` holds, for every secret that is entered, the origins the person saw and agreed to. A secret without them,
   * or with other ones than it would be sent to, is refused.
   */
  readonly save: (key: PluginKey, subject: Subject, values: { readonly [name: string]: Json }, shown?: ShownOrigins) => Effect.Effect<void, StorageFailed | InvalidValue>
  readonly secret: (key: SettingsKey, subject: Subject, name: string) => Effect.Effect<{ readonly value: string; readonly sendTo: readonly string[] } | undefined, StorageFailed>
  readonly removeAll: (key: PluginKey, what: "secrets" | "all") => Effect.Effect<void, StorageFailed>
}
