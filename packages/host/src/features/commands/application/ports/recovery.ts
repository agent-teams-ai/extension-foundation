import type { PendingDraft, PluginKey } from "./records.ts"

/** In-memory evidence held by the existing original work entry, never a canonical outcome. */
export type RecoveryClaim =
  | { readonly owner: string; readonly fact: string; readonly origin?: "settled" | "removal"; readonly reason?: string }
  | { readonly origin: "reservation"; readonly expected: { readonly key: PluginKey; readonly domainId: string; readonly draft: PendingDraft }
      readonly settled: () => boolean; readonly owner?: never; readonly fact?: never; readonly reason?: never }
export type RecoveryClaims = Map<string, RecoveryClaim>
