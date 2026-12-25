export interface PluginFiles {
  readonly put: (digest: string, files: ReadonlyMap<string, Uint8Array>) => Promise<void>  // the same digest twice is not an error
  readonly load: (digest: string, path: string) => Promise<unknown>                         // imports a built module
  readonly remove: (digest: string) => Promise<void>
}
