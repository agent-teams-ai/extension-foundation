import type { Json } from "@extension-foundation/core"

export type RecordKind = "installation" | "manifest" | "state" | "choices" | "grants" | "questions" | "events" | "settings"
export interface StoredRecord { readonly key: string; readonly revision: number; readonly value: Json }
/** Keys are ASCII text made by the Host. Ranges compare them byte by byte (PostgreSQL: COLLATE "C"). */
export interface PluginStorage {
  readonly read: (kind: RecordKind, key: string) => Promise<StoredRecord | undefined>
  readonly list: (kind: RecordKind, range: { readonly from: string; readonly to: string }) => Promise<readonly StoredRecord[]> // from <= key < to, sorted
  readonly save: (record: { readonly kind: RecordKind; readonly key: string; readonly value: Json; readonly expected: number | "absent" }) => Promise<{ readonly saved: true; readonly revision: number } | { readonly saved: false }>
  readonly remove: (kind: RecordKind, key: string, expected: number) => Promise<boolean>
}
