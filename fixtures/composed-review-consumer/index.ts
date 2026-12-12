import assert from "node:assert/strict";
import { mkdtemp, open, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createReviewAuthority } from "./authority.js";
import { captureReviewCandidates, reviewCompatibility, reviewConfiguration } from "./candidate.js";
import { reviewDomain, type ComposedReviewInputs } from "./contracts.js";
import { invocationBarriers } from "./controls.js";
import { constructReviewRuntime, type ReviewRuntime } from "./initial-owner.js";
import { runReviewJourney } from "./journey.js";
import type { ReviewEnvironment } from "./native-resource.js";
import { createReviewPreparation } from "./preparation.js";
import { observePreparationControls } from "./preparation-controls.js";

export type { ComposedReviewInputs } from "./contracts.js";
export type { AggregateReviewInputs } from "./aggregate-context.js";
export { observeAggregateReview } from "./aggregate.js";
export { observeRepeatedReview } from "./aggregate-history.js";
export { observeActiveReviewRestart } from "./active-renewal.js";

/** Installed TEST consumer only; no production Host, crash recovery or hostile-code support is claimed. */
export async function observeComposedReview(input: ComposedReviewInputs) {
  const previousWitness = Object.getOwnPropertyDescriptor(globalThis, "efReviewWitness");
  const witness = { evaluations: 0, effects: 0 };
  const initializerProbe = { evaluations: 0, effects: 0 };
  Object.assign(globalThis, { efReviewWitness: initializerProbe });
  const directory = await mkdtemp(join(input.stagingRoot, "composed-review-"));
  const barriers = invocationBarriers();
  let borrowed: Awaited<ReturnType<typeof open>> | undefined;
  let runtime: ReviewRuntime | undefined;
  try {
    const candidates = await captureReviewCandidates(input);
    assert.equal(candidates.initial.configuredSettings, undefined, "A Host override must not hide metadata ownership failures");
    const parsedCopy: unknown = JSON.parse(candidates.initial.encodedContributions);
    assert.ok(Array.isArray(parsedCopy));
    const callerRule = parsedCopy.find((value: unknown): value is { readonly id: string; readonly payload: { limit: number } } =>
      value !== null && typeof value === "object" && "id" in value && value.id === "document/title-length" &&
      "payload" in value && value.payload !== null && typeof value.payload === "object" &&
      "limit" in value.payload && typeof value.payload.limit === "number");
    assert.ok(callerRule);
    callerRule.payload.limit = 1;
    assert.deepEqual(reviewConfiguration(candidates.initial), { limit: 80 },
      "Changing a parsed caller copy cannot rewrite the captured signed default under its unchanged closure");
    assert.deepEqual(witness, { evaluations: 0, effects: 0 }, "Artifact capture and signed metadata preflight are inert");
    assert.deepEqual(initializerProbe, { evaluations: 0, effects: 0 }, "Reference initializer probes stay inert during capture");
    const siblingPath = join(directory, "borrowed-sibling.txt");
    await writeFile(siblingPath, "unrelated-sibling");
    borrowed = await open(siblingPath, "r");
    const host = createReviewAuthority(candidates.initial.description);
    const environment: ReviewEnvironment = { directory, borrowed, records: [], beforeInvoke: barriers.beforeInvoke,
      observations: witness, mayEvaluate: host.mayEvaluate, receive: (candidate, finding) => {
        const accepted = host.receive(candidate, finding);
        if (accepted) witness.effects++;
        return accepted;
      } };
    const preparationControls = await observePreparationControls({ initial: candidates.initial, environment, witness, initializerProbe,
      context: { domainId: reviewDomain, request: { attemptId: "native-controls", candidate: candidates.initial.description },
        baseline: host.authority.read() } });
    const compatibility = reviewCompatibility(candidates.candidates);
    const preparation = createReviewPreparation(candidates.candidates, environment);
    const constructed = await constructReviewRuntime({ initial: candidates.initial.description, enabled: host.mayEvaluate,
      authority: host.authority, compatibility, preparation });
    assert.equal(constructed.status, "ready");
    if (constructed.status !== "ready") throw new Error("enabled-review-host-refused-startup");
    runtime = constructed.runtime;
    assert.deepEqual(witness, { evaluations: 1, effects: 0 });
    const journey = await runReviewJourney({ runtime, candidates, host, barriers, environment, witness, checkpointPath: input.checkpointPath });
    assert.ok(borrowed.fd >= 0, "Borrowed input must outlive both generation Scope finalizers");
    assert.equal(await borrowed.readFile("utf8"), "unrelated-sibling");
    return { profile: "installed-gm-native-effect-lmu-review" as const, ...journey, preparationControls,
      actualEvaluations: witness.evaluations, actualEffects: witness.effects, borrowedSiblingPreserved: true,
      initialDigest: candidates.initial.artifact.facts.digest, replacementDigest: candidates.replacement.artifact.facts.digest };
  } finally {
    barriers.releaseAll();
    try { await runtime?.close(); }
    finally {
      try { await borrowed?.close(); }
      finally {
        try { await rm(directory, { recursive: true, force: true }); }
        finally {
          if (previousWitness === undefined) Reflect.deleteProperty(globalThis, "efReviewWitness");
          else Object.defineProperty(globalThis, "efReviewWitness", previousWitness);
        }
      }
    }
  }
}
