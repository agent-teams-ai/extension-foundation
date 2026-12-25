import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import type { Packages } from "../contracts/packages.ts"
import type { PackageSource } from "../contracts/source.ts"

export const PackagesContract = defineContract<Packages>()({ id: "extension-foundation/host/packages", revision: 1 })
/** The sources the application adds to the built-in `file` and `npm`. */
export const PackageSourcesContract = defineContract<readonly PackageSource[]>()({
  id: "extension-foundation/host/package-sources",
  revision: 1,
})

export interface PackagesPorts extends CapabilitiesOf<typeof PackagesContract | typeof PackageSourcesContract> {}
