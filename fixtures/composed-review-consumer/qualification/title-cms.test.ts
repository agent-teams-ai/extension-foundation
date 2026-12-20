import assert from "node:assert/strict";
import { test } from "node:test";
import { assertTitleCmsConformance } from "../chain-wasm-conformance.js";
import { assertProviderRemovalCmsConformance } from "./title-provider-removal-conformance.js";

test("Title TEST CMS roots pass smoke, isolation, contract and rejecting wiring checks", async () => {
  const result = await assertTitleCmsConformance();
  assert.equal(result.roots, 3);
  assert.equal(result.contractCases, 6);
  assert.deepEqual(result.smokeAttempts, [11, 9, 9]);
  assert.equal(result.wiring.orderedRowMutant, "conformance.wiring.mismatch");
  assert.equal(result.wiring.namespaceMutant, "conformance.namespaces.violation");
  assert.equal(result.wiring.cycle.reason, "graph.cycle");
  assert.equal(result.wiring.cycle.factories, 0);
});

test("C6 required and optional provider TEST graphs pass current CMS controls", async () => {
  const result = await assertProviderRemovalCmsConformance();
  assert.equal(result.roots, 4);
  assert.deepEqual(result.smokeAttempts, [5, 5, 3, 3]);
  assert.equal(result.contractCases, 4);
  assert.equal(result.requiredAbsent, "assembly.prepare.unresolved-binding");
  assert.equal(result.optionalRowAbsent, "assembly.prepare.unresolved-binding");
  assert.equal(result.bindingMutant, "conformance.wiring.mismatch");
  assert.equal(result.namespaceMutant, "conformance.namespaces.violation");
});
