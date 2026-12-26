import type { Json } from "@extension-foundation/core"

export interface StoredRecord {
  readonly key: string
  readonly revision: number
  readonly value: Json
}
export interface Storage {
  readonly read: (kind: "events", key: string) => Promise<StoredRecord | undefined>
  readonly list: (
    kind: "events",
    range: { readonly from: string; readonly to: string },
  ) => Promise<readonly StoredRecord[]>
  readonly save: (record: {
    readonly kind: "events"
    readonly key: string
    readonly value: Json
    readonly expected: number | "absent"
  }) => Promise<{ readonly saved: true; readonly revision: number } | { readonly saved: false }>
  readonly remove: (kind: "events", key: string, expected: number) => Promise<boolean>
}
