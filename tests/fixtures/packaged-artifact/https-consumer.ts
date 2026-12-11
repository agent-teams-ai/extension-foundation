import assert from "node:assert/strict";
import { ArtifactError } from "@extension-foundation/node-artifact";
import { observe, type FixtureInputs } from "./consumer.js";

/** Typed rejecting observer over the existing independently installed Host. */
export async function observeTransportRefusal(inputs: FixtureInputs) {
  await assert.rejects(observe(inputs), (error: unknown) => {
    assert.ok(error instanceof ArtifactError);
    assert.equal(error.code, "artifact.transport");
    assert.equal(error.message, "Native artifact command did not complete successfully");
    return true;
  });
  const witness: unknown = Reflect.get(globalThis, "efArtifactWitness");
  assert.ok(typeof witness === "object" && witness !== null && !Array.isArray(witness)
    && "evaluations" in witness && typeof witness.evaluations === "number"
    && "effects" in witness && typeof witness.effects === "number");
  assert.deepEqual(witness, { evaluations: 0, effects: 0 });
  return { evaluations: witness.evaluations, effects: witness.effects };
}
