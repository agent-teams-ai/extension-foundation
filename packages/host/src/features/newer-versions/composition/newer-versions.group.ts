import { group } from "@get-modular/effect"
import { newerVersionsModule } from "./newer-versions.module.ts"
export const newerVersionsGroup = group("extension-foundation/host/newer-versions", [newerVersionsModule])
