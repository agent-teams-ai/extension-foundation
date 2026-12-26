import type { SecretStore } from "../contracts/settings.ts"

/** A secret store in memory, for tests. It encrypts nothing. */
export function createMemorySecrets(): SecretStore {
  const values = new Map<string, string>()
  return Object.freeze({
    put: async (ref, value) => {
      values.set(ref, value)
    },
    get: async (ref) => values.get(ref),
    remove: async (ref) => {
      values.delete(ref)
    },
  } satisfies SecretStore)
}
