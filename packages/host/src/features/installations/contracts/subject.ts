export interface Subject { readonly kind: "person" | "agent" | "service"; readonly id: string; readonly for?: string }
