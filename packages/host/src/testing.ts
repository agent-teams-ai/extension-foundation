export { createMemorySecrets } from "./features/settings/testing/memory-secrets.ts"
export { createMemoryStorage, createMemoryStorageBacking } from "./features/installations/testing/memory-storage.ts"
export { storageChecks } from "./features/installations/testing/storage-checks.ts"
export type { StorageCheck } from "./features/installations/testing/storage-checks.ts"
export { createMemoryHistory } from "./features/history/testing/memory-history.ts"
export { historyChecks } from "./features/history/testing/history-checks.ts"
export type { HistoryCheck } from "./features/history/testing/history-checks.ts"
export type { HistoryLine, PluginHistory } from "./features/history/contracts/history.ts"

export { readStoredInstallation } from "./features/installations/testing/read-stored-installation.ts"

// Trusted synthetic application composition only; never expose to plugin or renderer code.
export { withTestOpening } from "./composition/testing-opening.ts"
export type { OpeningOwner } from "./composition/testing-opening.ts"
