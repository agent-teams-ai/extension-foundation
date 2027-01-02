export interface SettingsReuse {
  readonly archiveInstallationId: string
  readonly archiveRevision: number
  readonly installationId: string
  readonly operation: string
}
export interface SettingsReuseFacts {
  readonly operation: string
  readonly choice: string
  readonly installationId: string
  readonly archive: { readonly installationId: string; readonly revision: number; readonly digest: string; readonly data: string }
}
