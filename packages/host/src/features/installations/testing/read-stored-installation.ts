import type { PluginKey } from "../contracts/installations.ts"
import type { PluginStorage, StoredRecord } from "../contracts/storage.ts"
import { recordKey } from "../domain/record-key.ts"

/** Raw TEST observation without materializing a vacancy, borrowing a writer or waiting for runtime observation. */
export const readStoredInstallation = (storage: Pick<PluginStorage, "read">, key: PluginKey): Promise<StoredRecord | undefined> =>
  storage.read("installation", recordKey(key.area, key.plugin))
