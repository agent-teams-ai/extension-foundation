import type { Json } from "@extension-foundation/core"

export interface Conflict { readonly target: string; readonly field?: string; readonly contributions: readonly string[] }
/** `id`: the `add` contribution, stable for order and choices. `contribution` and `plugin`: who draws it now, the replacement if one is chosen. */
export interface PlacedItem { readonly id: string; readonly contribution: string; readonly plugin: string; readonly fields: { readonly [name: string]: Json } }
