import type { Json } from "@extension-foundation/core"

export interface StoredRecord {
  readonly key: string
  readonly revision: number
  readonly value: Json
}
export interface Storage {
  readonly read: (kind: "settings", key: string) => Promise<StoredRecord | undefined>
  readonly list: (
    kind: "settings",
    range: { readonly from: string; readonly to: string },
  ) => Promise<readonly StoredRecord[]>
  readonly save: (record: {
    readonly kind: "settings"
    readonly key: string
    readonly value: Json
    readonly expected: number | "absent"
  }) => Promise<{ readonly saved: true; readonly revision: number } | { readonly saved: false }>
  readonly remove: (kind: "settings", key: string, expected: number) => Promise<boolean>
}
export interface Secrets {
  readonly put: (ref: string, value: string) => Promise<void>
  readonly get: (ref: string) => Promise<string | undefined>
  readonly remove: (ref: string, completion?: "settled") => Promise<void>
}
