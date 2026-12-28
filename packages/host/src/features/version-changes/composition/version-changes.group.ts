import { group } from "@get-modular/effect"
import { versionChangesModule } from "./version-changes.module.ts"

export const versionChangesGroup = group("version-changes", [
  versionChangesModule,
])
