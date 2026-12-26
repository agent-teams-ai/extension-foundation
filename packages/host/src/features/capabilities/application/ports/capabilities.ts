import type { Json } from "@extension-foundation/core"

export interface Entry {
  readonly id: string
  readonly effect: "read" | "change" | "send" | "run"
  readonly contract: string
  readonly importance?: "ordinary" | "important"
  readonly object?: { readonly type: string }
  readonly only?: { readonly required: boolean }
  readonly parts?: readonly string[]
}

export interface Owner<Info extends Entry, Origin> {
  readonly list: () => readonly Info[]
  readonly run: (id: string, input: Json, origin: Origin) => Promise<Json>
}
