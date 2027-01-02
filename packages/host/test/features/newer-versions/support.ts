import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import type { Packages } from "../../../src/features/packages/contracts/packages.ts"
import type { NewerVersions } from "../../../src/features/newer-versions/contracts/newer-versions.ts"
import { PackagesContract, InstallationsContract, NewerVersionsContract } from "../../../src/features/newer-versions/composition/newer-versions.contracts.ts"
import type { NewerVersionsPorts } from "../../../src/features/newer-versions/composition/newer-versions.contracts.ts"
import { newerVersionsGroup } from "../../../src/features/newer-versions/composition/newer-versions.group.ts"
import type { Installation, Installations } from "../../../src/features/installations/contracts/installations.ts"
const owner = { authority: "extension-foundation", path: ["host"] }
const packagesDeclaration = declareModule({
  moduleId: "extension-foundation/host/packages", implementationId: "extension-foundation/host/packages/default",
  owner, provides: [PackagesContract.provide()], slots: [],
})
const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root", implementationId: "extension-foundation/host/test-root/default",
  owner, provides: [], slots: [NewerVersionsContract.slot("newer", required())],
})

export class Roots extends Context.Service<Roots, { readonly feature: { readonly newer: NewerVersions } }>()(
  "test/newer-versions/Roots",
) {}

const installationsDeclaration = declareModule({
  moduleId: "extension-foundation/host/installations", implementationId: "extension-foundation/host/installations/memory",
  owner, provides: [InstallationsContract.provide()], slots: [],
})
const unused = () => Effect.die("unexpected mutation in metadata discovery")
export const prepareFeature = (listing: Packages, list: Installations["list"]) => {
  const installations: Installations = {
    pending: () => Effect.die("unexpected pending inventory"),
    get: unused, list, manifest: unused, create: unused, save: unused, remove: unused,
    choices: unused, saveChoices: unused, observe: unused, reserve: unused, resume: unused,
    reserveAdmitted: unused, completeAdmitted: unused, complete: unused, outcome: unused,
  }
  const records = implement<NewerVersionsPorts>()(installationsDeclaration, () => Effect.succeed({
    instance: installations, capabilities: { "extension-foundation/host/installations": installations },
  }))
  const packages = listing
  const host = implement<NewerVersionsPorts>()(packagesDeclaration, () =>
    Effect.succeed({
      instance: packages,
      capabilities: { "extension-foundation/host/packages": packages },
    }),
  )
  const root = implement<NewerVersionsPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }),
  )
  return effectFor<NewerVersionsPorts>().prepare({
    profileId: "extension-foundation/host/newer-versions/test",
    modules: [group("extension-foundation/host/test", [host, records, newerVersionsGroup, root])],
    roots: { feature: root },
  })
}

/** Runs the program over the built module, inside one module lifetime. */
export const withNewer = async <A, E>(
  listing: Packages,
  program: (newer: NewerVersions) => Effect.Effect<A, E>,
  current: () => readonly Installation[],
): Promise<A> => {
  const result = await prepareFeature(listing, (area) => Effect.sync(() => ({ items: current().filter((i) => i.key.area === area), broken: [] })))
  if (result.status !== "prepared") {
    throw new Error(JSON.stringify(result))
  }
  return Effect.runPromise(
    Effect.scoped(Effect.provide(Effect.flatMap(Roots, ({ feature }) => program(feature.newer)), result.prepared.layer(Roots))),
  )
}
