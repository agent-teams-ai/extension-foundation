import { dataPlan } from "@extension-foundation/core"
import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { StorageFailed } from "../../installations/contracts/errors.ts"
import type { Dependencies } from "../application/ports/changes.ts"
import { migrate } from "../application/use-cases/migrate.ts"
import { oneWay } from "../application/use-cases/one-way.ts"
import { takeBack } from "../application/use-cases/take-back.ts"
import type { VersionChanges } from "../contracts/version-changes.ts"
import { affected } from "../domain/affected.ts"
import type { VersionChangesPorts } from "./version-changes.contracts.ts"
import { versionChangesDeclaration } from "./version-changes.declaration.ts"
import { publicMigrationFailure } from "./version-changes.errors.ts"

export const versionChangesModule = implement<VersionChangesPorts>()(versionChangesDeclaration, (dependencies) => {
  const { "state-sets": sets, files } = dependencies
  const deps: Dependencies = { sets, files,
    storageFailure: (cause) => new StorageFailed({ cause }) }
  const changes: VersionChanges = Object.freeze({
    data: dataPlan,
    affected,
    migrate: (change) => migrate(deps, change).pipe(Effect.mapError(publicMigrationFailure)),
    takeBack: (change) => takeBack(deps, change).pipe(Effect.mapError(publicMigrationFailure)),
    oneWay: (change) => oneWay(deps, change),
  } satisfies VersionChanges)
  return Effect.succeed({ instance: changes, capabilities: { "extension-foundation/host/version-changes": changes } })
})
