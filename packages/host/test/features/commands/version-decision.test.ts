import assert from "node:assert/strict"
import test from "node:test"
import { installationDecision, versionDecision } from "../../../src/features/commands/application/records/version-decision.ts"
import { installationOf } from "../../../src/features/installations/testing/installation.ts"

test("mechanical reservation revisions do not alter consent but physical generation and data do", () => {
  const current = installationOf()
  assert.equal(installationDecision(current), installationDecision({ ...current, revision: current.revision + 1, generationSequence: current.generationSequence + 1 }))
  assert.notEqual(installationDecision(current), installationDecision({ ...current, generationId: "another-physical-generation" }))
  assert.notEqual(installationDecision(current), installationDecision({ ...current, data: "another-data-set" }))
  const decision = { replaces: { version: "1.0.0", revision: 1 }, affected: ["x/handler"], digest: "one" }
  assert.equal(versionDecision(decision), versionDecision({ ...decision, replaces: { ...decision.replaces, revision: 2 } }))
  assert.notEqual(versionDecision(decision), versionDecision({ ...decision, affected: ["y/handler"] }))
  assert.notEqual(versionDecision(decision), versionDecision({ ...decision, digest: "two" }))
})
