import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { defineContract } from "@get-modular/assembly";
import type { PreparationContext } from "live-module-updates";
import type { ReviewPlugin } from "../../tests/fixtures/packaged-artifact/review-contract.js";
import type { CapturedReviewCandidate } from "./contracts.js";
import type { ReviewEnvironment, ScopedReviewEnvironment } from "./native-resource.js";
import { createReviewPreparation } from "./preparation.js";
import { prepareReviewGraph } from "./review.module.js";

/** Concrete controls for the only new custody bridge, using real captured artifacts and native FDs. */
export async function observePreparationControls(input: {
  readonly initial: CapturedReviewCandidate;
  readonly environment: ReviewEnvironment;
  readonly context: PreparationContext;
  readonly witness: { evaluations: number; effects: number };
  readonly initializerProbe: { evaluations: number; effects: number };
}) {
  const directory = await mkdtemp(join(input.environment.directory, "preparation-controls-"));
  const environment: ScopedReviewEnvironment = { ...input.environment, domainId: input.context.domainId,
    directory, records: [], mayEvaluate: () => false };
  const preparation = createReviewPreparation([input.initial], environment);
  const before = { ...input.witness };
  const beforeInitializer = { ...input.initializerProbe };
  try {
    for (const spec of [{ id: "document/unselected-review", revision: 2 },
      { id: "document/review-rule", revision: 1 }, { id: "document/review-rule", revision: 3 }]) {
      const capability = defineContract<ReviewPlugin>()(spec);
      await assert.rejects(prepareReviewGraph(input.initial, environment, capability), /unsupported-review-capability-profile/u);
      assert.equal(environment.records.length, 0);
      assert.deepEqual(input.witness, before);
      assert.deepEqual(input.initializerProbe, beforeInitializer);
    }
    const inert = preparation.open(input.context);
    assert.equal(environment.records.length, 0);
    const inertClose = inert.close();
    assert.equal(inert.close(), inertClose, "The adapter must return its original native-close observation");
    assert.deepEqual(await inertClose, { complete: true, settled: true, debts: [] });
    await assert.rejects(async () => { await inert.prepare(); }, /review-preparation-is-not-reusable/u);
    const early = preparation.open(input.context);
    const latePreparation = early.prepare();
    const earlyClose = early.close();
    await assert.rejects(Promise.resolve(latePreparation), /review-preparation-closed-before-acquisition/u);
    assert.deepEqual(await earlyClose, { complete: true, settled: true, debts: [] });
    assert.equal(environment.records.length, 0, "Close during inert graph preparation cannot acquire afterwards");
    const denied = preparation.open(input.context);
    try {
      await assert.rejects(async () => { await denied.prepare(); }, /Current Host authority refused evaluation/u);
    } finally {
      const original = denied.close();
      assert.equal(denied.close(), original);
      assert.deepEqual(await original, { complete: true, settled: true, debts: [] });
    }
    assert.equal(environment.records.length, 1, "The refusal must really exercise partial native startup");
    const native = environment.records[0];
    assert.ok(native);
    assert.equal(native.file.fd, -1);
    assert.equal(native.releases, 1);
    await assert.rejects(native.file.stat(), { code: "EBADF" });
    assert.deepEqual(input.witness, before, "Authority refusal cannot evaluate the captured provider");
    assert.deepEqual(input.initializerProbe, beforeInitializer, "Reference initializer probes cannot run after authority refusal");
    await environment.borrowed.stat();
    return { inertOwner: true, closeBeforeAcquisition: true, failedStartupFilesClosed: 1, originalCloseIdentity: true };
  } finally { await rm(directory, { recursive: true, force: true }); }
}
