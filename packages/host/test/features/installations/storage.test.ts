import test from "node:test"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import { storageChecks } from "../../../src/features/installations/testing/storage-checks.ts"

for (const check of storageChecks(async () => ({
  storage: createMemoryStorage(),
  dispose: async () => {},
}))) {
  test(`memory storage: ${check.name}`, check.run)
}
