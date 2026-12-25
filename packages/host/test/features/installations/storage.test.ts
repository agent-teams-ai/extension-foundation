import test from "node:test"
import { createMemoryStorage, storageChecks } from "../../../src/testing.ts"

for (const check of storageChecks(async () => ({ storage: createMemoryStorage(), dispose: async () => {} }))) {
  test(`memory storage: ${check.name}`, check.run)
}
