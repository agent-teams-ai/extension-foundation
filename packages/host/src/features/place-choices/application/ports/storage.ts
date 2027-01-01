import type { Json } from "@extension-foundation/core"
export interface Record { readonly key: string; readonly revision: number; readonly value: Json }
export interface Storage {
  readonly read: (kind: "places", key: string) => Promise<Record | undefined>
  readonly save: (record: { readonly kind: "places"; readonly key: string; readonly value: Json; readonly expected: number | "absent" }) => Promise<{ readonly saved: true; readonly revision: number } | { readonly saved: false }>
}
