import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { createNodeArtifactVerifier, type NodeArtifactTools } from "@extension-foundation/node-artifact";
import type { SignedInput } from "./consumer.js";
import type { QuotaPlugin, QuotaSettings, ReviewPlugin } from "./review-contract.js";

const plugin = (value: unknown): value is ReviewPlugin & QuotaPlugin =>
  value !== null && typeof value === "object" && !Array.isArray(value) &&
    "review" in value && typeof value.review === "function" &&
    "publishFinding" in value && typeof value.publishFinding === "function" &&
    "admitQueue" in value && typeof value.admitQueue === "function";

/** Owner-authored expected results, independent of either implementation source. */
function semanticCases(value: ReviewPlugin & QuotaPlugin): readonly string[] {
  const passed: string[] = [];
  const check = (name: string, run: () => void) => { run(); passed.push(name); };
  const settings = Object.freeze({ limit: 5 });
  const quota: QuotaSettings = Object.freeze({ capacity: 8, queues: Object.freeze(["review", "export"]) });

  check("empty-title", () => assert.equal(value.review("", settings), null));
  check("ascii-boundary", () => assert.equal(value.review("12345", settings), null));
  check("ascii-over-limit", () =>
    assert.equal(value.review("123456", settings), "Title length 6 exceeds 5"));
  check("utf16-boundary", () => assert.equal(value.review("\u{1f600}", { limit: 2 }), null));
  check("utf16-over-limit", () =>
    assert.equal(value.review("\u{1f600}", { limit: 1 }), "Title length 2 exceeds 1"));
  check("formatter-unused-without-finding", () => {
    const seen: string[] = [];
    const format = (finding: string) => { seen.push(finding); return "unexpected formatting"; };
    assert.equal(value.review("", settings, format), null);
    assert.equal(value.review("12345", settings, format), null);
    assert.deepEqual(seen, []);
  });
  check("formatter-once-with-finding", () => {
    const seen: string[] = [];
    const result = value.review("123456", settings, finding => {
      seen.push(finding);
      return `[formatted] ${finding}`;
    });
    assert.equal(result, "[formatted] Title length 6 exceeds 5");
    assert.deepEqual(seen, ["Title length 6 exceeds 5"]);
  });
  check("formatter-exception-identity-no-retry", () => {
    for (const failure of [new Error("formatter sentinel"), Object.freeze({ code: "formatter sentinel" })]) {
      let calls = 0;
      assert.throws(() => value.review("123456", settings, () => { calls++; throw failure; }),
        (error: unknown) => error === failure);
      assert.equal(calls, 1);
    }
  });
  check("receiver-allow-once", () => {
    const seen: string[] = [];
    assert.equal(value.publishFinding("owner finding", finding => { seen.push(finding); return true; }), true);
    assert.deepEqual(seen, ["owner finding"]);
  });
  check("receiver-deny-once-no-retry", () => {
    const seen: string[] = [];
    assert.equal(value.publishFinding("denied finding", finding => { seen.push(finding); return false; }), false);
    assert.deepEqual(seen, ["denied finding"]);
  });
  check("receiver-exception-identity-no-retry", () => {
    for (const failure of [new Error("receiver sentinel"), "receiver sentinel"]) {
      const seen: string[] = [];
      assert.throws(() => value.publishFinding("failed finding", finding => { seen.push(finding); throw failure; }),
        (error: unknown) => error === failure);
      assert.deepEqual(seen, ["failed finding"]);
    }
  });
  check("quota-allowed", () =>
    assert.deepEqual(value.admitQueue("review", 3, quota), { allowed: true, free: 5 }));
  check("quota-full", () =>
    assert.deepEqual(value.admitQueue("review", 8, quota), { allowed: false, free: 0 }));
  check("quota-unknown", () =>
    assert.deepEqual(value.admitQueue("unknown", 3, quota), { allowed: false, free: 5 }));
  return Object.freeze(passed);
}

/** Run in the independently installed Host process; no module unload is claimed. */
export async function observeAuthors(input: {
  readonly tools: NodeArtifactTools;
  readonly stagingRoot: string;
  readonly initial: SignedInput;
  readonly replacement: SignedInput;
}) {
  const previousWitness = Object.getOwnPropertyDescriptor(globalThis, "efReviewWitness");
  const witness = { evaluations: 0, effects: 0 };
  Object.defineProperty(globalThis, "efReviewWitness", { value: witness, configurable: true, writable: true });
  try {
    assert.deepEqual(await readdir(input.stagingRoot), [], "The oracle starts with empty owned staging");
    assert.notEqual(input.initial.digest, input.replacement.digest, "Two author archives must have distinct identities");
    const verifier = createNodeArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot });
    const captured = [];
    for (const [name, signed] of [["initial", input.initial], ["replacement", input.replacement]] as const) {
      const { signatureBytes, ...request } = signed;
      assert.equal(request.expected.contract, "document/review-rule");
      assert.equal(request.expected.revision, 1);
      assert.equal(request.expected.loader, "document-review-v1");
      const artifact = await verifier.verify({ ...request, signatureBundle: Uint8Array.from(signatureBytes) });
      assert.equal(artifact.facts.digest, request.digest);
      assert.equal(artifact.facts.publisherKeyDigest, request.trustedPublisher.keyDigest);
      const modules = artifact.facts.files.filter(file => file.kind === "module");
      assert.equal(modules.length, 1);
      assert.ok(modules[0]);
      captured.push({ name, request, artifact, moduleDigest: modules[0].digest });
      assert.deepEqual(await readdir(input.stagingRoot), [], "Verification releases its private native staging");
    }
    assert.deepEqual(witness, { evaluations: 0, effects: 0 }, "Capturing both signed authors remains inert");
    assert.equal(new Set(captured.map(item => item.moduleDigest)).size, 2,
      "Different metadata cannot stand in for separately authored executable bytes");
    const authors = [];
    const evaluationIds = new Set<string>();
    for (const { name, request, artifact, moduleDigest } of captured) {
      let authorityCalls = 0;
      const evaluated = await artifact.evaluate({
        contract: "document/review-rule", revision: 1, loader: "document-review-v1",
        authorize: facts => {
          authorityCalls++;
          return facts.digest === request.digest && facts.publisher === request.trustedPublisher.id &&
            facts.publisherKeyDigest === request.trustedPublisher.keyDigest &&
            facts.target === request.expected.target && facts.scope === request.expected.scope;
        },
        validate: plugin,
      });
      assert.equal(authorityCalls, 1);
      assert.equal(witness.evaluations, authors.length + 1, "Each distinct author is actually evaluated once");
      const cases = semanticCases(evaluated.value);
      assert.equal(cases.length, 14);
      assert.equal(witness.effects, authors.length + 1, "Only the allowed receiver call records an effect");
      evaluationIds.add(evaluated.evaluationId);
      authors.push({ name, digest: artifact.facts.digest, moduleDigest, cases });
    }
    assert.equal(evaluationIds.size, 2);
    return { profile: "independent-review-author-contract" as const, authors, casesPerAuthor: 14,
      totalCases: authors.reduce((count, author) => count + author.cases.length, 0),
      actualEvaluations: witness.evaluations, actualEffects: witness.effects, stagingEmpty: true };
  } finally {
    try { assert.deepEqual(await readdir(input.stagingRoot), [], "The completed oracle retains no native staging"); }
    finally {
      if (previousWitness === undefined) Reflect.deleteProperty(globalThis, "efReviewWitness");
      else Object.defineProperty(globalThis, "efReviewWitness", previousWitness);
    }
  }
}
