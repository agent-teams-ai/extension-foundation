import assert from "node:assert/strict";
import type { CompositionPlan } from "@get-modular/core";

/** Hand-authored consumer oracle; no expected binding is derived from the compiled graph. */
export function assertReviewWiring(plan: CompositionPlan): void {
  assert.deepEqual(plan.roots, ["fixture/review-operation"]);
  assert.deepEqual(plan.bindings.map(binding => ({ consumer: binding.consumerImplementationId,
    slot: binding.slotId, providers: binding.providerImplementationIds, capability: binding.capabilityId }))
    .sort((left, right) => left.slot.localeCompare(right.slot)), [
    { consumer: "fixture/review-operation", slot: "borrowed", providers: ["fixture/borrowed-input"], capability: "fixture/borrowed-resource" },
    { consumer: "fixture/review-operation", slot: "file", providers: ["fixture/verified-review"], capability: "fixture/review-resource" },
    { consumer: "fixture/review-operation", slot: "plugin", providers: ["fixture/verified-review"], capability: "document/review-rule" },
  ]);
}
