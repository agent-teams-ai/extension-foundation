import { declareModule } from "@get-modular/assembly"
import { CapabilitiesContract } from "../features/access/composition/access.contracts.ts"
import { ApplicationEventsContract } from "../features/actions/composition/actions.contracts.ts"
import { PluginStorageContract } from "../features/installations/composition/installations.contracts.ts"
import { PackageSourcesContract } from "../features/packages/composition/packages.contracts.ts"
import { PluginFilesContract } from "../features/plugin-instance/composition/plugin-instance.contracts.ts"

const owner = { authority: "extension-foundation", path: ["host"] }

/** What the application gives the Host; the Host borrows it and never closes it. */
export const storageInputDeclaration = declareModule({
  moduleId: "extension-foundation/host/storage",
  implementationId: "extension-foundation/host/storage/application",
  owner,
  provides: [PluginStorageContract.provide()],
  slots: [],
})
export const filesInputDeclaration = declareModule({
  moduleId: "extension-foundation/host/files",
  implementationId: "extension-foundation/host/files/application",
  owner,
  provides: [PluginFilesContract.provide()],
  slots: [],
})
export const capabilitiesInputDeclaration = declareModule({
  moduleId: "extension-foundation/host/capabilities",
  implementationId: "extension-foundation/host/capabilities/application",
  owner,
  provides: [CapabilitiesContract.provide()],
  slots: [],
})
export const eventsInputDeclaration = declareModule({
  moduleId: "extension-foundation/host/application-events",
  implementationId: "extension-foundation/host/application-events/application",
  owner,
  provides: [ApplicationEventsContract.provide()],
  slots: [],
})
export const sourcesInputDeclaration = declareModule({
  moduleId: "extension-foundation/host/package-sources",
  implementationId: "extension-foundation/host/package-sources/application",
  owner,
  provides: [PackageSourcesContract.provide()],
  slots: [],
})
