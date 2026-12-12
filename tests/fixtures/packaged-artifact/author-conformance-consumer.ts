import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { createNodeArtifactVerifier, type NodeArtifactTools } from "@extension-foundation/node-artifact";
import type { SignedInput } from "./consumer.js";
import type { QuotaPlugin, ReviewPlugin } from "./review-contract.js";
import { checkReviewContract } from "./review-conformance.js";
import { reviewArtifactBinding } from "./review-contributions.js";

const plugin = (value: unknown): value is ReviewPlugin & QuotaPlugin =>
  value !== null && typeof value === "object" && !Array.isArray(value) &&
    "review" in value && typeof value.review === "function" &&
    "publishFinding" in value && typeof value.publishFinding === "function" &&
    "admitQueue" in value && typeof value.admitQueue === "function";


/** Run in the independently installed Host process; no module unload is claimed. */
export async function observeAuthors(input: {
  readonly tools: NodeArtifactTools;
  readonly stagingRoot: string;
  readonly initial: SignedInput;
  readonly replacement: SignedInput;
}) {
  return observeSignedAuthors(input, true);
}

/** Ordinary external implementations need no TEST global or instrumentation. */
export async function observeExternalAuthors(input: Parameters<typeof observeAuthors>[0]) {
  return observeSignedAuthors(input, false);
}

async function observeSignedAuthors(input: Parameters<typeof observeAuthors>[0], fixtureWitness: boolean) {
  const previousWitness = Object.getOwnPropertyDescriptor(globalThis, "efReviewWitness");
  const witness = { evaluations: 0, effects: 0 };
  if (fixtureWitness) Object.defineProperty(globalThis, "efReviewWitness", { value: witness, configurable: true, writable: true });
  try {
    assert.deepEqual(await readdir(input.stagingRoot), [], "The oracle starts with empty owned staging");
    assert.notEqual(input.initial.digest, input.replacement.digest, "Two author archives must have distinct identities");
    const verifier = createNodeArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot });
    const captured = [];
    for (const [name, signed] of [["initial", input.initial], ["replacement", input.replacement]] as const) {
      const { signatureBytes, ...request } = signed;
      assert.equal(request.expected.contract, "document/review-rule");
      assert.equal(request.expected.revision, 2);
      assert.equal(request.expected.loader, "document-review-v2");
      const artifact = await verifier.verify({ ...request, signatureBundle: Uint8Array.from(signatureBytes) });
      assert.equal(artifact.facts.digest, request.digest);
      assert.equal(artifact.facts.publisherKeyDigest, request.trustedPublisher.keyDigest);
      const modules = artifact.facts.files.filter(file => file.kind === "module");
      assert.equal(modules.length, 1);
      assert.ok(modules[0]);
      captured.push({ name, request, artifact, moduleDigest: modules[0].digest });
      assert.deepEqual(await readdir(input.stagingRoot), [], "Verification releases its private native staging");
    }
    if (fixtureWitness) assert.deepEqual(witness, { evaluations: 0, effects: 0 }, "Capturing both signed authors remains inert");
    assert.equal(new Set(captured.map(item => item.moduleDigest)).size, 2,
      "Different metadata cannot stand in for separately authored executable bytes");
    const authors = [];
    const evaluationIds = new Set<string>();
    let observedEvaluations = 0;
    let observedEffects = 0;
    for (const { name, request, artifact, moduleDigest } of captured) {
      let authorityCalls = 0;
      const evaluated = await artifact.evaluate({
        ...reviewArtifactBinding,
        authorize: facts => {
          authorityCalls++;
          return facts.digest === request.digest && facts.publisher === request.trustedPublisher.id &&
            facts.publisherKeyDigest === request.trustedPublisher.keyDigest &&
            facts.target === request.expected.target && facts.scope === request.expected.scope;
        },
        validate: plugin,
      });
      assert.equal(authorityCalls, 1);
      observedEvaluations++;
      if (fixtureWitness) assert.equal(witness.evaluations, observedEvaluations, "Each distinct author is actually evaluated once");
      const { cases, allowedEffects } = checkReviewContract(evaluated.value);
      assert.equal(cases.length, 14);
      observedEffects += allowedEffects;
      if (fixtureWitness) assert.equal(witness.effects, observedEffects, "Only the allowed receiver call records an effect");
      evaluationIds.add(evaluated.evaluationId);
      authors.push({ name, digest: artifact.facts.digest, moduleDigest, cases });
    }
    assert.equal(evaluationIds.size, 2);
    return { profile: fixtureWitness ? "independent-review-author-contract" as const : "external-review-author-contract" as const, authors, casesPerAuthor: 14,
      totalCases: authors.reduce((count, author) => count + author.cases.length, 0),
      actualEvaluations: observedEvaluations, actualEffects: observedEffects, stagingEmpty: true };
  } finally {
    try { assert.deepEqual(await readdir(input.stagingRoot), [], "The completed oracle retains no native staging"); }
    finally {
      if (fixtureWitness) {
        if (previousWitness === undefined) Reflect.deleteProperty(globalThis, "efReviewWitness");
        else Object.defineProperty(globalThis, "efReviewWitness", previousWitness);
      }
    }
  }
}
