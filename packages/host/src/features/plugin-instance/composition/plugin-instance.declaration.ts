import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import {
  InstallationContract,
  ManifestContract,
  PluginFilesContract,
  PluginPortsContract,
} from "./plugin-instance.contracts.ts"

const owner = { authority: "extension-foundation", path: ["host"] }

export const pluginInstanceDeclaration = declareModule({
  moduleId: "extension-foundation/host/plugin-instance",
  implementationId: "extension-foundation/host/plugin-instance/default",
  owner,
  provides: [],
  slots: [
    InstallationContract.slot("installation", required()),
    ManifestContract.slot("manifest", required()),
    PluginPortsContract.slot("ports", required()),
    PluginFilesContract.slot("files", required()),
  ],
})

export const installationInputDeclaration = declareModule({
  moduleId: "extension-foundation/host/plugin-instance-installation",
  implementationId: "extension-foundation/host/plugin-instance-installation/borrowed",
  owner,
  provides: [InstallationContract.provide()],
  slots: [],
})
export const manifestInputDeclaration = declareModule({
  moduleId: "extension-foundation/host/plugin-instance-manifest",
  implementationId: "extension-foundation/host/plugin-instance-manifest/borrowed",
  owner,
  provides: [ManifestContract.provide()],
  slots: [],
})
export const portsInputDeclaration = declareModule({
  moduleId: "extension-foundation/host/plugin-instance-ports",
  implementationId: "extension-foundation/host/plugin-instance-ports/borrowed",
  owner,
  provides: [PluginPortsContract.provide()],
  slots: [],
})
export const filesInputDeclaration = declareModule({
  moduleId: "extension-foundation/host/plugin-instance-files",
  implementationId: "extension-foundation/host/plugin-instance-files/borrowed",
  owner,
  provides: [PluginFilesContract.provide()],
  slots: [],
})
