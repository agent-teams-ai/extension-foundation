// What the application sees of secrets; nothing here needs Effect.

/** By the name of a secret, in the order of the declaration of its `sendTo`. */
export type ShownOrigins = { readonly [secret: string]: readonly string[] }

/** Implemented by the application, which keeps the values encrypted. */
export interface SecretStore {
  readonly put: (ref: string, value: string) => Promise<void>
  readonly get: (ref: string) => Promise<string | undefined>
  readonly remove: (ref: string) => Promise<void>
}
