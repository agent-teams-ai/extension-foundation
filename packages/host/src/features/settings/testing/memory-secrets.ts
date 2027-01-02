import type { SecretStore } from "../contracts/settings.ts"

/** A secret store in memory, for tests. It encrypts nothing. */
export function createMemorySecrets(): SecretStore {
  const values = new Map<string, string>()
  const retired = new Set<string>()
  return Object.freeze({
    put: async (ref, value) => {
      if (!retired.has(ref) && !values.has(ref)) {values.set(ref, value)}
    },
    get: async (ref) => values.get(ref),
    remove: async (ref, completion) => {
      values.delete(ref)
      if (completion === "settled") {retired.delete(ref)}
      else {retired.add(ref)}
    },
  } satisfies SecretStore)
}
