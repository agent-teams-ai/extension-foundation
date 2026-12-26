import type { Json } from "@extension-foundation/core"

/** Scheme, host and port only: no path, user name, query or wildcard. */
const shape = /^https?:\/\/[^/?#@\\*\s]+\/?$/iu

/** The normal form of an origin; `undefined` for anything else. */
export function originOf(value: unknown): string | undefined {
  if (typeof value !== "string" || !shape.test(value)) {
    return undefined
  }
  try {
    return new URL(value).origin
  } catch {
    return undefined
  }
}

/** The origins a secret may be sent to, each `{ setting }` replaced; `undefined` if one is not an origin. */
export function originsOf(
  sendTo: readonly (string | { readonly setting: string })[],
  valueOf: (setting: string) => Json | undefined,
): readonly string[] | undefined {
  const origins = sendTo.map((entry) => originOf(typeof entry === "string" ? entry : valueOf(entry.setting)))
  return origins.every((origin) => origin !== undefined) ? origins : undefined
}
