import type { Json } from "@extension-foundation/core"

export interface Destination {
  readonly url: URL
  /** The application allows this origin to be local or plain HTTP. */
  readonly exempt: boolean
}

const listed = (limit: Json): readonly unknown[] => {
  const { to } = typeof limit === "object" && limit !== null && !Array.isArray(limit) ? limit as { readonly to?: unknown } : {}
  return Array.isArray(to) ? to : []
}

/** The check of every address, also of every redirect. `undefined`: the plugin may not go there. */
export const destinationOf = (
  url: URL,
  limits: readonly Json[],
  allow: readonly string[],
): Destination | undefined => {
  const exempt = allow.includes(url.origin)
  const protocol = url.protocol === "https:" || (exempt && url.protocol === "http:")
  const named = limits.some((limit) => listed(limit).includes(url.origin))
  return protocol && named && url.username === "" && url.password === "" ? { url, exempt } : undefined
}

export const parsed = (address: string, base?: URL): URL | undefined => URL.parse(address, base) ?? undefined
