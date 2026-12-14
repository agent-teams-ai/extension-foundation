import type { OwnerExtensionPoint } from "@extension-foundation/core";

interface Limit { readonly limit: number }

export const limitPoint = {
  id: "queue/limit", revision: 1,
  contracts: [{ operation: "add", id: "queue/limit-settings", revision: 1,
    validate: (value): value is Limit => typeof value === "object" && value !== null &&
      Object.keys(value).length === 1 && "limit" in value && typeof value.limit === "number" &&
      Number.isSafeInteger(value.limit) && value.limit > 0,
  }],
} as const satisfies OwnerExtensionPoint<Limit>;
