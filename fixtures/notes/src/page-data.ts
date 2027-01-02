import type { Json } from "@extension-foundation/core";

export type PageData =
  | { readonly kind: "unavailable"; readonly code: "cleanup-not-settled" }
  | { readonly kind: "notes"; readonly items: readonly { readonly id: string; readonly project: string; readonly title: string; readonly text: string }[] }
  | { readonly kind: "notes-limited" }
  | { readonly kind: "notification"; readonly title: string; readonly open?: { readonly target: string; readonly input: Json } };
