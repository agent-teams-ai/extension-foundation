import { declareModule } from "@get-modular/assembly"
import { implement } from "@get-modular/effect"
import { required } from "@get-modular/core"
import { Effect } from "effect"
import type { PluginStorage } from "../contracts/storage.ts"
import { ArchiveContract, PluginStorageContract, type InstallationsPorts } from "./installations.contracts.ts"
import { installationsGroup } from "./installations.group.ts"
import { installationsModule } from "./installations.module.ts"

export interface InstallationFixturePorts extends InstallationsPorts {}

/** Actual installation/data owners with the caller's storage and original conditional witnesses. */
export function buildInstallationTestFeature(storage: PluginStorage) {
  const declaration = declareModule({
    moduleId: "extension-foundation/host/storage", implementationId: "extension-foundation/host/storage/memory",
    owner: { authority: "extension-foundation", path: ["host"] }, provides: [PluginStorageContract.provide()], slots: [],
  })
  const provider = implement<InstallationsPorts>()(declaration, () =>
    Effect.succeed({ instance: storage, capabilities: { "extension-foundation/host/storage": storage } }))
  const archiveDeclaration = declareModule({
    moduleId: "extension-foundation/host/installation-archive-test", implementationId: "extension-foundation/host/installation-archive-test/root",
    owner: { authority: "extension-foundation", path: ["host"] }, provides: [], slots: [ArchiveContract.slot("archive", required())],
  })
  const archive = implement<InstallationsPorts>()(archiveDeclaration, dependencies =>
    Effect.succeed({ instance: dependencies.archive, capabilities: {} }))
  return Object.freeze({ modules: Object.freeze([provider, installationsGroup, archive] as const), root: installationsModule, archive })
}
