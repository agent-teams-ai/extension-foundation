import { declareModule } from "@get-modular/assembly"
import { ApplicationCapabilitiesContract } from "../features/capabilities/composition/capabilities.contracts.ts"
import { PluginHistoryContract } from "../features/history/composition/history.contracts.ts"
import { NetworkAllowContract } from "../features/network/composition/network.contracts.ts"
import { RightsContract } from "../features/rights/composition/rights.contracts.ts"
import { SecretStoreContract } from "../features/settings/composition/settings.contracts.ts"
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
  moduleId: "extension-foundation/host/application-capabilities",
  implementationId: "extension-foundation/host/application-capabilities/application",
  owner,
  provides: [ApplicationCapabilitiesContract.provide()],
  slots: [],
})
export const networkAllowInputDeclaration = declareModule({
  moduleId: "extension-foundation/host/network-allow",
  implementationId: "extension-foundation/host/network-allow/application",
  owner,
  provides: [NetworkAllowContract.provide()],
  slots: [],
})
export const rightsInputDeclaration = declareModule({
  moduleId: "extension-foundation/host/rights",
  implementationId: "extension-foundation/host/rights/application",
  owner,
  provides: [RightsContract.provide()],
  slots: [],
})
export const historyInputDeclaration = declareModule({
  moduleId: "extension-foundation/host/plugin-history",
  implementationId: "extension-foundation/host/plugin-history/application",
  owner,
  provides: [PluginHistoryContract.provide()],
  slots: [],
})
export const secretsInputDeclaration = declareModule({
  moduleId: "extension-foundation/host/secret-store",
  implementationId: "extension-foundation/host/secret-store/application",
  owner,
  provides: [SecretStoreContract.provide()],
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
