// What the application sees of secrets; nothing here needs Effect.

/** By the name of a secret, in the order of the declaration of its `sendTo`. */
export type { SettingsOrigins as ShownOrigins } from "./review.ts"

/** Implemented by the application, which keeps the values encrypted. */
export interface SecretStore {
  readonly put: (ref: string, value: string) => Promise<void>
  readonly get: (ref: string) => Promise<string | undefined>
  /**
   * Retires an opaque, never-reused reference. Without `settled`, this must fence all puts, including late puts:
   * a completed removal may never be undone by a put of that reference. Repeated removal is harmless.
   * `settled` permits physical deletion only after the owner has closed publication and proved every put completed.
   * Adapters may retain an opaque fence for uncertain puts; no secret bytes may remain in that fence.
   */
  readonly remove: (ref: string, completion?: "settled") => Promise<void>
}
