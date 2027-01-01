import type { PluginStorage } from "../contracts/storage.ts"
import { buildInstallationTestFeature, type InstallationFixturePorts } from "../composition/testing-feature.ts"

export interface InstallationTestPorts extends InstallationFixturePorts {}

/** Uses the owner's actual TEST composition, without exposing a composition contract. */
export function createInstallationTestFeature(storage: PluginStorage) {
  return buildInstallationTestFeature(storage)
}
