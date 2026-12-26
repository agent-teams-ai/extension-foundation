export interface Subject { readonly kind: "person" | "agent" | "service"; readonly id: string; readonly for?: string }
/** The contribution of a plugin that calls or takes part. */
export interface Caller { readonly plugin: string; readonly version: string; readonly contribution: string }
