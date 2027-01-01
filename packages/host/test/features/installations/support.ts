import { installationOf } from "../../../src/features/installations/testing/installation.ts"
import type { Manifest, ManifestState } from "@extension-foundation/core"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import {
  ArchiveContract, StateSetsContract, InstallationCustodyContract,
  InstallationsContract,
  PluginStatesContract,
  PluginStorageContract,
} from "../../../src/features/installations/composition/installations.contracts.ts"
import type { InstallationsPorts } from "../../../src/features/installations/composition/installations.contracts.ts"
import { installationsGroup } from "../../../src/features/installations/composition/installations.group.ts"
import type { InstallationCustody } from "../../../src/features/installations/contracts/custody.ts"
import type { Archive } from "../../../src/features/installations/contracts/archive.ts"
import type { StateSets } from "../../../src/features/installations/contracts/state-sets.ts"
import type { Installations } from "../../../src/features/installations/contracts/installations.ts"
import type { PluginStates } from "../../../src/features/installations/contracts/plugin-states.ts"
import type { PluginStorage } from "../../../src/features/installations/contracts/storage.ts"

export const storageDeclaration = declareModule({
  moduleId: "extension-foundation/host/storage",
  implementationId: "extension-foundation/host/storage/memory",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [PluginStorageContract.provide()],
  slots: [],
})

export class Feature extends Context.Service<
  Feature,
  {
    readonly installations: Installations
    readonly states: PluginStates
    readonly sets: StateSets
    readonly archive: Archive
    readonly custody: InstallationCustody
  }
>()("test/Feature") {}

const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root",
  implementationId: "extension-foundation/host/test-root/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [],
  slots: [InstallationsContract.slot("installations", required()), PluginStatesContract.slot("states", required()), StateSetsContract.slot("sets", required()), ArchiveContract.slot("archive", required()), InstallationCustodyContract.slot("custody", required())],
})

export const prepareFeature = (provider: Effect.Effect<PluginStorage, Error>) => {
  const storage = implement<InstallationsPorts>()(storageDeclaration, () =>
    Effect.map(provider, (value) => ({
      instance: value,
      capabilities: { [PluginStorageContract.id]: value },
    })),
  )
  const root = implement<InstallationsPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }),
  )
  return effectFor<InstallationsPorts>().prepare({
    profileId: "extension-foundation/host/installations/test",
    modules: [storage, group("extension-foundation/host/test", [installationsGroup, root])],
    roots: { feature: root },
  })
}

export class Roots extends Context.Service<
  Roots,
  {
    readonly feature: { readonly installations: Installations; readonly states: PluginStates; readonly sets: StateSets; readonly archive: Archive; readonly custody: InstallationCustody }
  }
>()("test/Roots") {}

/** Runs the program over modules built on the given storage, inside one module lifetime. */
export const withFeature = async <A, E>(
  storage: PluginStorage,
  program: (feature: { readonly installations: Installations; readonly states: PluginStates; readonly sets: StateSets; readonly archive: Archive; readonly custody: InstallationCustody }) => Effect.Effect<A, E>,
): Promise<A> => {
  const result = await prepareFeature(Effect.succeed(storage))
  if (result.status !== "prepared") {
    throw new Error(JSON.stringify(result))
  }
  return Effect.runPromise(
    Effect.provide(
      Effect.flatMap(Roots, ({ feature }) => program(feature)),
      result.prepared.layer(Roots),
    ),
  )
}

const counter = (id: string, extra: Partial<ManifestState> = {}): ManifestState => ({
  id,
  value: { type: "integer" },
  initial: 0,
  keep: "always",
  for: "person",
  allow: [],
  ...extra,
})

export const manifest: Manifest = {
  format: 1,
  id: "acme/notes",
  version: "1.0.0",
  title: "Notes",
  builtWith: "0.0.0",
  contributes: [],
  needs: [],
  opens: { places: [], items: [], operations: [], events: [] },
  requires: [],
  state: [
    counter("acme/notes/count"),
    counter("acme/notes/session", { keep: "session" }),
    counter("acme/notes/shared", { for: "everyone" }),
    {
      ...counter("acme/notes/shape"),
      value: { type: "object", properties: { n: { type: "integer" } }, required: ["n"], additionalProperties: false },
      initial: { n: 0 },
    },
    { ...counter("acme/notes/text"), value: { type: "string" }, initial: "" },
    counter("acme/notes/tally", {
      for: "object",
      key: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      object: { type: "acme/thing", id: ["id"] },
    }),
    { ...counter("acme/notes/draft", { keep: "session" }), value: { type: "array" }, initial: [] },
  ],
  settings: [],
  environment: [],
  files: [],
}

export const installation = (plugin: string, area = "team") => installationOf({
  key: { area, plugin },
  version: "1.0.0",
  digest: `sha256:${plugin}`,
  source: "file:x",
  enabled: true,
  runsAs: { kind: "person" as const, id: "alice" },
})
