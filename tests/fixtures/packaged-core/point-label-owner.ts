import type { OwnerExtensionPoint } from "@extension-foundation/core";

interface Label { readonly label: string }

export const labelPoint = {
  id: "document/label", revision: 1,
  contracts: [{ operation: "add", id: "document/label-settings", revision: 1,
    validate: (value): value is Label => typeof value === "object" && value !== null &&
      Object.keys(value).length === 1 && "label" in value && typeof value.label === "string",
  }],
} as const satisfies OwnerExtensionPoint<Label>;
