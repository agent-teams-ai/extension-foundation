import type { Capabilities, Installations, Packages } from "./records.ts"

export interface Sources {
  readonly installations: Installations
  readonly packages: Packages
  readonly capabilities: Capabilities
}
