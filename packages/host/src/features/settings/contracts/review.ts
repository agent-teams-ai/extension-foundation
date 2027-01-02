import type { Json } from "@extension-foundation/core"

export type SettingsOrigins = { readonly [secret: string]: readonly string[] }
export type SettingsOwner = "person" | "everyone"
export type SettingsRevision = number | "absent"

export interface InstallationReview {
  readonly installationId: string
  readonly installationRevision: number
  readonly revision: SettingsRevision
}

/** The caller returns this snapshot unchanged. The authenticated subject selects the personal owner. */
export type SettingsExpected = InstallationReview & (
  | { readonly owner: "everyone" }
  | { readonly owner: "person"; readonly sharedRevision: SettingsRevision }
)

export interface SettingsReview {
  readonly expected: SettingsExpected
  readonly values: { readonly [name: string]: Json }
  readonly origins: SettingsOrigins
}

export interface SettingsEdit {
  readonly expected: SettingsExpected
  readonly values: { readonly [name: string]: Json }
  readonly shown?: SettingsOrigins
}

export type SettingsWrite = {
  readonly values: { readonly [name: string]: Json }
  readonly shown?: SettingsOrigins
} & (
  | { readonly expected: SettingsExpected; readonly installationId?: never; readonly installationRevision?: never }
  | { readonly installationId: string; readonly installationRevision: number; readonly expected?: never }
)
