import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { onePerPlugin, renamesOf, withCurrentNames } from "../domain/current-names.ts"
import { needProblems } from "../domain/need-problems.ts"
import type { Names } from "../contracts/names.ts"
import type { NamesPorts } from "./names.contracts.ts"
import { namesDeclaration } from "./names.declaration.ts"

export const namesModule = implement<NamesPorts>()(namesDeclaration, ({ capabilities, collections }) =>
  Effect.sync(() => {
    const names: Names = Object.freeze({
      current: (manifests) => {
        const { rename } = renamesOf(capabilities.list(), onePerPlugin(manifests))
        return { manifests: manifests.map((manifest) => withCurrentNames(manifest, rename)), rename }
      },
      check: (area, manifest, active) => needProblems(capabilities.list(), manifest, active, collections.filter((entry) => entry.area === area)),
    } satisfies Names)
    return { instance: names, capabilities: { "extension-foundation/host/names": names } }
  }),
)
