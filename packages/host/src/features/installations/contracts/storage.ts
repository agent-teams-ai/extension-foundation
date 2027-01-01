import type { Json } from "@extension-foundation/core"

export type RecordKind = "installation" | "manifest" | "state" | "choices" | "grants" | "questions" | "events" | "settings" | "archive" | "places"
export interface StoredRecord { readonly key: string; readonly revision: number; readonly value: Json }
/** Keys are ASCII text made by the Host. Ranges compare them byte by byte (PostgreSQL: COLLATE "C"). */
/** Numeric revisions never repeat for a key, including across removal. */
export interface PluginStorage {
  readonly installationSlots: InstallationSlots
  readonly read: (kind: RecordKind, key: string) => Promise<StoredRecord | undefined>
  readonly list: (kind: RecordKind, range: { readonly from: string; readonly to: string }) => Promise<readonly StoredRecord[]> // from <= key < to, sorted
  readonly save: (record: { readonly kind: RecordKind; readonly key: string; readonly value: Json; readonly expected: number | "absent" }) => Promise<{ readonly saved: true; readonly revision: number } | { readonly saved: false }>
  readonly remove: (kind: RecordKind, key: string, expected: number) => Promise<boolean>
}

/** A writer is admitted by the adapter's exclusive profile owner, not by a timeout. */
export interface InstallationSlots {
  readonly session: () => Promise<{ readonly owner: string; readonly exclusive: true }>
  readonly claim: () => Promise<string>
  readonly release: (owner: string) => Promise<void>
  readonly observe: (key: string, owner: string, vacant: Json) => Promise<ConditionalRecord>
  readonly compare: (record: {
    readonly key: string; readonly owner: string; readonly condition: string; readonly value: Json
  }) => Promise<{ readonly saved: true; readonly revision: number; readonly condition: string } | { readonly saved: false }>
}
export interface ConditionalRecord extends StoredRecord { readonly condition: string }
