import assert from "node:assert/strict";
import {
  ArtifactError, createNodeArtifactVerifier, type NodeArtifactTools, type VerifiedNodeArtifact,
} from "@extension-foundation/node-artifact";
import { fixtureEncodedByteLimit, qualifyCandidate, type FixturePoint } from "./candidate-admission.js";
import type { SignedInput } from "./consumer.js";
import { quotaSettings, reviewSettings, type QuotaPlugin, type ReviewPlugin, type ReviewSettings } from "./review-contract.js";
import { quotaPayloadContract, quotaPoint, reviewArtifactBinding, reviewPayloadContract, reviewPoint } from "./review-contributions.js";

export interface ReviewInputs {
  readonly tools: NodeArtifactTools;
  readonly stagingRoot: string;
  readonly base: SignedInput;
  readonly alternateBase: SignedInput;
  readonly baseWithRule: SignedInput;
  readonly extension: SignedInput;
  readonly previousAbi: SignedInput;
  readonly incompatibleContract: SignedInput;
  readonly ambiguousMetadata: SignedInput;
  readonly multipleRules: SignedInput;
  readonly optionalRule: SignedInput;
  readonly invalidSettings: SignedInput;
  readonly operationContractMismatch: SignedInput;
  readonly semanticRefusals: readonly { readonly name: string; readonly request: SignedInput; readonly reason: string }[];
  readonly unknownOptional: SignedInput;
  readonly reordered: SignedInput;
  readonly unrelated: SignedInput;
}

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const plugin = (value: unknown): value is ReviewPlugin & QuotaPlugin =>
  record(value) && typeof value.review === "function" && typeof value.admitQueue === "function" &&
    typeof value.publishFinding === "function";

function metadata(artifact: VerifiedNodeArtifact, identity: string) {
  // This private fixture retains the compact round-trip restriction of the
  // existing OCI manifest profile, with a byte bound before decoding or parsing.
  const bytes = artifact.readAsset("data/labels.json");
  if (bytes.byteLength > fixtureEncodedByteLimit) throw new Error("encoded-byte-limit");
  const source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const decoded: unknown = JSON.parse(source);
  if (JSON.stringify(decoded) !== source) throw new Error("ambiguous-fixture-metadata");
  assert.ok(record(decoded) && Object.keys(decoded).sort().join(",") === "contributions,pluginId,requiredDigest");
  assert.equal(decoded.pluginId, identity);
  assert.ok(decoded.requiredDigest === null || typeof decoded.requiredDigest === "string" &&
    /^sha256:[a-f0-9]{64}$/u.test(decoded.requiredDigest));
  return { requiredDigest: decoded.requiredDigest, contributions: decoded.contributions };
}

/** Disposable trusted cooperative TEST Host; this fixture has no resolver or lifecycle engine. */
export async function observeReview(input: ReviewInputs) {
  const witness = { evaluations: 0, effects: 0 };
  const initializerProbe = { evaluations: 0, effects: 0 };
  let payloadPredicates = 0;
  const counted = <Payload>(validate: (value: unknown) => value is Payload) =>
    (value: unknown): value is Payload => { payloadPredicates++; return validate(value); };
  const points: readonly FixturePoint<unknown>[] = [
    { ...reviewPoint, contracts: [
      { operation: "add", ...reviewPayloadContract, validate: counted(reviewSettings) },
      // Metadata-only second tuple: this Host's executable profile remains Add.
      { operation: "observe", id: "document/review-observer", revision: 1, validate: counted(reviewSettings) },
    ] },
    { ...quotaPoint,
      contracts: [{ operation: "add", ...quotaPayloadContract, validate: counted(quotaSettings) }] },
  ];
  // Only reference negative fixtures use this optional initializer probe.
  Object.assign(globalThis, { efReviewWitness: initializerProbe });
  const verifier = createNodeArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot });
  const verify = ({ signatureBytes, ...request }: SignedInput) =>
    verifier.verify({ ...request, signatureBundle: Uint8Array.from(signatureBytes) });
  let evaluationRequests = 0;
  // Current authority covers only these selected verified bytes, never all signed code.
  const evaluationAllowlist = new Set([
    input.extension.digest, input.unknownOptional.digest, input.reordered.digest, input.unrelated.digest,
  ]);
  const evaluate = (artifact: VerifiedNodeArtifact) => artifact.evaluate({
    ...reviewArtifactBinding,
    authorize: facts => {
      evaluationRequests++;
      return facts.digest === artifact.facts.digest && evaluationAllowlist.has(facts.digest);
    },
    validate: (value): value is ReviewPlugin & QuotaPlugin => {
      witness.evaluations++;
      return plugin(value);
    },
  });

  // A single exact dependency remains an owner-declared requirement, not graph resolution.
  async function admit(baseRequest: SignedInput | undefined, request: SignedInput, formatAvailable: boolean, override?: unknown) {
    let configured: ReviewSettings | undefined;
    if (override !== undefined) {
      if (!reviewSettings(override)) throw new Error("invalid-settings");
      configured = Object.freeze({ limit: override.limit });
    }
    if (baseRequest === undefined) throw new Error("dependency-missing");
    const base = await verify(baseRequest);
    const baseMetadata = metadata(base, "publisher/fixture/a");
    if (baseMetadata.requiredDigest !== null || !Array.isArray(baseMetadata.contributions) ||
      baseMetadata.contributions.length !== 0) throw new Error("unsupported-dependency-profile");
    const candidate = await verify(request);
    const declaration = metadata(candidate, "publisher/fixture/b");
    if (declaration.requiredDigest !== base.facts.digest) throw new Error("dependency-conflict");
    const encoded = JSON.stringify(declaration.contributions);
    if (encoded === undefined) throw new Error("invalid-candidate-envelope");
    const selected = qualifyCandidate(encoded, points);
    if (!selected.ok) throw new Error(selected.reason);
    // Both semantic owners must finish before exposing any selected implementation.
    const rule = selected.selected.find(entry => entry.id === "document/title-length");
    const quota = selected.selected.find(entry => entry.id === "account/review-budget");
    if (selected.selected.length !== 2 || rule === undefined || quota === undefined || !rule.required || !quota.required ||
      rule.operation !== "add" || quota.operation !== "add" ||
      rule.extensionPoint.id !== reviewPoint.id || quota.extensionPoint.id !== quotaPoint.id ||
      !reviewSettings(rule.payload) || !quotaSettings(quota.payload)) throw new Error("unsupported-review-rule-profile");
    const effective = configured ?? rule.payload;
    // Export names are Host literals. JSON cannot supply an import, entry point or grant.
    const reviewBinding = Object.freeze({ digest: candidate.facts.digest, point: rule.extensionPoint,
      contract: rule.contract, operation: rule.operation, export: "review" as const });
    const quotaBinding = Object.freeze({ digest: candidate.facts.digest, point: quota.extensionPoint,
      contract: quota.contract, operation: quota.operation, export: "admitQueue" as const });
    const format = formatAvailable ? (finding: string) => `[format] ${finding}` : undefined;
    const capabilityOmissions = formatAvailable ? [] : ["document/format"];
    const evaluated = await evaluate(candidate);
    const review = evaluated.value[reviewBinding.export];
    const admitQueue = evaluated.value[quotaBinding.export];
    const publishFinding = evaluated.value.publishFinding;
    return { review: (...args: Parameters<ReviewPlugin["review"]>) => review(...args),
      admitQueue: (...args: Parameters<QuotaPlugin["admitQueue"]>) => admitQueue(...args),
      publishFinding: (...args: Parameters<ReviewPlugin["publishFinding"]>) => publishFinding(...args),
      effective, quota: quota.payload, omitted: selected.omitted, format, capabilityOmissions,
      bindings: [reviewBinding, quotaBinding], digest: candidate.facts.digest };
  }

  const unrelated = await verify(input.unrelated);
  assert.equal(metadata(unrelated, "publisher/fixture/d").requiredDigest, null);
  const independent = await evaluate(unrelated);
  const independentReview = independent.value.review;
  const unrelatedBefore = independentReview("123456789", { limit: 5 });
  assert.equal(unrelatedBefore, "unrelated control");
  assert.deepEqual(witness, { evaluations: 1, effects: 0 }, "The actual module evaluation probe is live");
  assert.deepEqual(initializerProbe, { evaluations: 1, effects: 0 }, "The reference initializer probe is live");
  const initialEvaluations = evaluationRequests;
  let preflightRefusals = 0;
  const rejection = async (attempt: Promise<unknown>, expected: RegExp | ((error: unknown) => boolean)) => {
    await assert.rejects(attempt, expected);
    preflightRefusals++;
    assert.equal(evaluationRequests, initialEvaluations, "Refusal exposes no selected prefix to evaluation");
    assert.deepEqual(witness, { evaluations: 1, effects: 0 }, "Refused signed bytes were never evaluated or used");
    assert.deepEqual(initializerProbe, { evaluations: 1, effects: 0 }, "Refusal cannot run the reference initializer");
  };
  const refusal = (code: string) => (error: unknown) => error instanceof ArtifactError && error.code === code;
  const previousAbi = await verify(input.previousAbi);
  assert.deepEqual({ contract: previousAbi.facts.contract, revision: previousAbi.facts.revision, loader: previousAbi.facts.loader },
    { contract: "document/review-rule", revision: 1, loader: "document-review-v1" });
  await rejection(evaluate(previousAbi), refusal("artifact.binding"));
  await rejection(admit(input.base, { ...input.extension, signatureBytes: input.base.signatureBytes }, false), refusal("artifact.signature"));
  await rejection(admit(input.base, { ...input.extension, digest: `sha256:${"0".repeat(64)}` }, false), refusal("artifact.transport"));
  await rejection(admit(input.base, { ...input.extension,
    expected: { ...input.extension.expected, revision: 1 } }, false), refusal("artifact.identity"));
  await rejection(admit(input.base, input.incompatibleContract, false), /unsupported-required-revision/u);
  await rejection(admit(input.base, input.ambiguousMetadata, false), /ambiguous-fixture-metadata/u);
  await rejection(admit(input.base, input.multipleRules, false), /unsupported-review-rule-profile/u);
  await rejection(admit(input.base, input.optionalRule, false), /unsupported-review-rule-profile/u);
  await rejection(admit(undefined, input.extension, false), /dependency-missing/u);
  await rejection(admit(input.alternateBase, input.extension, false), /dependency-conflict/u);
  await rejection(admit(input.baseWithRule, input.extension, false), /unsupported-dependency-profile/u);
  await rejection(admit(input.base, input.invalidSettings, false), /invalid-contribution-payload/u);
  await rejection(admit(input.base, input.extension, false, { limit: 0 }), /invalid-settings/u);
  for (const item of input.semanticRefusals) {
    await rejection(admit(input.base, item.request, false), error => error instanceof Error && error.message === item.reason);
  }
  const beforeTuple = payloadPredicates;
  await rejection(admit(input.base, input.operationContractMismatch, false), /unsupported-operation-contract/u);
  const tuplePredicateCalls = payloadPredicates - beforeTuple;
  assert.equal(tuplePredicateCalls, 0, "The complete signed candidate refuses before even its valid prefix's predicate");

  const beforeUseful = payloadPredicates;
  const admitted = await admit(input.base, input.extension, false);
  assert.equal(payloadPredicates - beforeUseful, 2, "Successful admission proves both owner predicate counters are live");
  assert.deepEqual(admitted.effective, { limit: 80 });
  assert.equal(admitted.review("123456789", admitted.effective), null);
  assert.equal(admitted.format, undefined);
  assert.deepEqual(admitted.capabilityOmissions, ["document/format"]);
  assert.deepEqual(admitted.omitted, []);
  const quotaResult = admitted.admitQueue("review", 3, admitted.quota);
  assert.deepEqual(quotaResult, { allowed: true, free: 5 });
  assert.equal(admitted.admitQueue("review", 8, admitted.quota).allowed, false);
  assert.equal(admitted.admitQueue("unknown", 3, admitted.quota).allowed, false);
  const override = { limit: 5 };
  const pending = admit(input.base, input.extension, false, override);
  override.limit = 100;
  const configured = await pending;
  assert.deepEqual(configured.effective, { limit: 5 });
  assert.ok(Object.isFrozen(configured.effective) && Object.isFrozen(configured.quota) && Object.isFrozen(configured.quota.queues));
  const finding = configured.review("123456789", configured.effective);
  assert.equal(finding, "Title length 9 exceeds 5");
  assert.equal(configured.review("abc", configured.effective), null);
  const formatted = await admit(input.base, input.extension, true, { limit: 5 });
  assert.equal(typeof formatted.format, "function");
  assert.deepEqual(formatted.capabilityOmissions, []);
  assert.equal(formatted.review("123456789", formatted.effective, formatted.format), "[format] Title length 9 exceeds 5");
  const optional = await admit(input.base, input.unknownOptional, false);
  assert.deepEqual(optional.omitted, [{ id: "optional/presentation", reason: "unknown-point" }]);
  assert.deepEqual(optional.admitQueue("review", 3, optional.quota), quotaResult);
  const reordered = await admit(input.base, input.reordered, false);
  assert.deepEqual(reordered.effective, admitted.effective);
  assert.deepEqual(reordered.admitQueue("review", 3, reordered.quota), quotaResult);
  for (const value of [admitted, optional, reordered]) {
    assert.deepEqual(value.bindings.map(binding => [binding.digest, binding.point.id, binding.contract.id, binding.operation, binding.export]), [
      [value.digest, "document/review", "document/review-rule", "add", "review"],
      [value.digest, "scheduler/admission", "scheduler/quota", "add", "admitQueue"],
    ]);
  }

  // Receiver owns current effect authority; this is not a product grant store.
  const effectiveGrants = new Set(["publisher/fixture/a"]);
  let generation = 1;
  const admittedGeneration = generation;
  const writes: string[] = [];
  const receive = (text: string) => {
    if (!effectiveGrants.has("publisher/fixture/b") || generation !== admittedGeneration ||
      configured.digest !== input.extension.digest) return false;
    writes.push(text);
    witness.effects++;
    return true;
  };
  assert.equal(configured.publishFinding(finding, receive), false, "A's grant cannot authorize B");
  assert.deepEqual(writes, []);
  effectiveGrants.add("publisher/fixture/b");
  assert.equal(configured.publishFinding(finding, receive), true);
  effectiveGrants.delete("publisher/fixture/b");
  assert.equal(configured.publishFinding(finding, receive), false);
  effectiveGrants.add("publisher/fixture/b");
  generation++;
  assert.equal(configured.publishFinding(finding, receive), false);
  assert.deepEqual(writes, [finding]);
  assert.equal(independentReview("123456789", { limit: 5 }), unrelatedBefore);
  assert.equal(evaluationRequests - initialEvaluations, 5);
  assert.deepEqual(witness, { evaluations: 6, effects: 1 });
  return { finding, quota: quotaResult, omitted: admitted.omitted, optionalOmissions: optional.omitted,
    capabilityOmissions: admitted.capabilityOmissions, writes, preflightRefusals, receiverRefusals: 3,
    tuplePredicateCalls,
    refusalEvaluations: 0, refusalEffects: 0, actualEvaluations: witness.evaluations, actualEffects: witness.effects,
    unrelatedUnchanged: true, selected: { base: input.base.digest, extension: configured.digest } };
}
