import assert from "node:assert/strict"
import { Effect } from "effect"
import type { Installation } from "../../../src/features/installations/contracts/installations.ts"
import type { AdmissionFacts } from "../../../src/features/installations/contracts/selection.ts"

/** TEST owner admission, checking the real canonical facts supplied inside the installation mutation. */
export const admissionFor = (current: Installation, operation: string) => (facts: AdmissionFacts) => Effect.sync(() => {
  assert.equal(Object.isFrozen(facts), true)
  assert.equal(Object.isFrozen(facts.request), true)
  assert.deepEqual(facts.key, current.key)
  assert.equal(facts.installationId, current.installationId)
  assert.equal(facts.binding.operation, operation)
  assert.deepEqual(facts.binding.by, current.runsAs)
  assert.equal(facts.request.domainId, current.domainId)
  assert.deepEqual(facts.request.expectedHead, { generationId: current.generationId, revision: current.headRevision })
})
