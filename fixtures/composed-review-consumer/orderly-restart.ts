import assert from "node:assert/strict";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { createReviewAuthority } from "./authority.js";
import type { ReviewCheckpoint } from "./contracts.js";
import { constructReviewRuntime } from "./initial-owner.js";

/** Only an orderly, already drained and removed Host publishes this private checkpoint. */
export async function persistOrderlyDisabledCheckpoint(path: string, checkpoint: ReviewCheckpoint) {
  assert.equal(checkpoint.enabled, false);
  const encoded = JSON.stringify({ ...checkpoint, removed: true });
  assert.ok(Buffer.byteLength(encoded) < 32 * 1024);
  await writeFile(path, encoded, { flag: "wx" });
  return { profile: "orderly-disabled-host-checkpoint" as const, retainedReceipts: checkpoint.receipts.length };
}

/** Invoked only by the second independently spawned Host after the first process exits. */
export async function observeDisabledReviewRestart(input: {
  readonly checkpointPath: string;
  readonly stagingRoot: string;
  /** Handwritten outer oracle derived from signed inputs, never from the persisted bytes. */
  readonly expected: ReviewCheckpoint;
}) {
  const previousWitness = Object.getOwnPropertyDescriptor(globalThis, "efReviewWitness");
  const witness = { evaluations: 0, effects: 0 };
  Object.defineProperty(globalThis, "efReviewWitness", { value: witness, configurable: true, writable: true });
  try {
    assert.deepEqual(await readdir(input.stagingRoot), []);
    const bytes = await readFile(input.checkpointPath);
    assert.ok(bytes.byteLength < 32 * 1024);
    const restored: unknown = JSON.parse(bytes.toString("utf8"));
    // This TEST supports exactly the known disabled record. It does not admit an
    // arbitrary recovery format, active checkpoint, schema migration or crash state.
    assert.equal(input.expected.enabled, false);
    assert.deepEqual(restored, { ...input.expected, removed: true });
    const checkpoint = restored as ReviewCheckpoint;
    const host = createReviewAuthority(checkpoint.current, checkpoint);
    assert.deepEqual(host.checkpoint(), input.expected);
    assert.deepEqual(host.authority.read(), { domainId: "fixture/document-review",
      head: { generationId: "review-B", revision: "review-head/1" }, basis: "review-disabled/2" });

    const original = input.expected.receipts[0];
    assert.ok(original && original.status === "committed");
    const found = await host.authority.lookup(original.request);
    assert.equal(found.status, "known");
    if (found.status !== "known") throw new Error("original-review-receipt-lost");
    assert.deepEqual(found.receipt, original);
    const repeated = await host.authority.publish(original.request);
    assert.equal(repeated, found.receipt, "Replaying an original request returns its retained receipt, including while disabled");
    assert.deepEqual(host.checkpoint(), input.expected, "An idempotent replay cannot publish again or rewrite the head");

    let compatibilityCalls = 0;
    let preparationCalls = 0;
    const startup = await constructReviewRuntime({ initial: checkpoint.current, enabled: host.mayEvaluate,
      authority: host.authority,
      compatibility: { check: () => { compatibilityCalls++; throw new Error("disabled-host-reached-compatibility"); } },
      preparation: { open: () => { preparationCalls++; throw new Error("disabled-host-acquired-generation"); } },
    });
    assert.deepEqual(startup, { status: "refused", reason: "disabled" });
    assert.deepEqual({ compatibilityCalls, preparationCalls }, { compatibilityCalls: 0, preparationCalls: 0 });
    assert.equal(host.receive(checkpoint.current, "disabled restart must not write"), false);
    assert.deepEqual(host.writes, []);
    assert.deepEqual(witness, { evaluations: 0, effects: 0 });
    assert.deepEqual(await readdir(input.stagingRoot), []);
    assert.deepEqual(host.checkpoint(), input.expected);
    return { profile: "orderly-disabled-fresh-process-restart" as const, startup,
      retainedReceipts: checkpoint.receipts.length, originalReceiptReplayed: true,
      checkpointUnchanged: true, compatibilityCalls, preparationCalls, ...witness, stagingEmpty: true };
  } finally {
    if (previousWitness === undefined) Reflect.deleteProperty(globalThis, "efReviewWitness");
    else Object.defineProperty(globalThis, "efReviewWitness", previousWitness);
  }
}
