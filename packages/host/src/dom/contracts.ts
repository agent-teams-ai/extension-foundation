import type { DrawnComponent } from "@extension-foundation/core/ui"

export type CreateComponent = (kind: string, onFailure?: (error: unknown) => void) => DrawnComponent | undefined
/** A page-approved image and its attachment-scoped custody. */
export interface ImageLease { readonly url: string; readonly close: () => void }
