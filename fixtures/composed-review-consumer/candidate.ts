import assert from "node:assert/strict";
import { createNodeArtifactVerifier, type VerifiedNodeArtifact } from "@extension-foundation/node-artifact";
import type { CandidateDescription, CompatibilityPort } from "live-module-updates";
import { fixtureEncodedByteLimit, qualifyCandidate, type FixturePoint } from "../../tests/fixtures/packaged-artifact/candidate-admission.js";
import { quotaSettings, reviewSettings, type ReviewSettings } from "../../tests/fixtures/packaged-artifact/review-contract.js";
import {
  quotaPayloadContract, quotaPoint, reviewPayloadContract, reviewPoint,
} from "../../tests/fixtures/packaged-artifact/review-contributions.js";
import { reviewInvocationContract, type CapturedReviewCandidate, type ComposedReviewInputs } from "./contracts.js";

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Shared private carrier reader: captured inert bytes, no candidate evaluation. */
export function readReviewMetadata(artifact: VerifiedNodeArtifact, identity: string) {
  const bytes = artifact.readAsset("data/labels.json");
  if (bytes.byteLength > fixtureEncodedByteLimit) throw new Error("encoded-byte-limit");
  const source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const decoded: unknown = JSON.parse(source);
  if (JSON.stringify(decoded) !== source) throw new Error("ambiguous-fixture-metadata");
  assert.ok(record(decoded) && Object.keys(decoded).sort().join(",") === "contributions,pluginId,requiredDigest");
  assert.equal(decoded.pluginId, identity);
  assert.ok(decoded.requiredDigest === null || typeof decoded.requiredDigest === "string" &&
    /^sha256:[a-f0-9]{64}$/u.test(decoded.requiredDigest));
  const encodedContributions = JSON.stringify(decoded.contributions);
  assert.ok(encodedContributions !== undefined);
  return Object.freeze({ requiredDigest: decoded.requiredDigest, encodedContributions });
}

const points: readonly FixturePoint<unknown>[] = [
  { ...reviewPoint, contracts: [{ operation: "add", ...reviewPayloadContract, validate: reviewSettings }] },
  { ...quotaPoint, contracts: [{ operation: "add", ...quotaPayloadContract, validate: quotaSettings }] },
];

export async function captureReviewCandidates(input: ComposedReviewInputs) {
  assert.ok(reviewSettings(input.replacementSettings), "The Host configuration must satisfy its semantic contract");
  const replacementSettings = Object.freeze({ limit: input.replacementSettings.limit });
  const verifier = createNodeArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot });
  const verify = ({ signatureBytes, ...request }: ComposedReviewInputs["base"]) =>
    verifier.verify({ ...request, signatureBundle: Uint8Array.from(signatureBytes) });
  const base = await verify(input.base);
  const baseMetadata = readReviewMetadata(base, "publisher/fixture/a");
  assert.equal(baseMetadata.requiredDigest, null);
  assert.equal(baseMetadata.encodedContributions, "[]");
  const candidates: CapturedReviewCandidate[] = [];
  for (const [generationId, request, configuredSettings] of [
    ["review-A", input.initial, undefined], ["review-B", input.replacement, replacementSettings],
    ["review-incompatible", input.incompatible, replacementSettings],
  ] as const) {
    const artifact = await verify(request);
    const metadata = readReviewMetadata(artifact, "publisher/fixture/b");
    assert.equal(metadata.requiredDigest, base.facts.digest);
    // The artifact binds the signed default; an explicit Host override is part
    // of this private closure identity and is captured before any suspension.
    const closureId = configuredSettings === undefined ? artifact.facts.digest
      : `${artifact.facts.digest}/review-limit/${configuredSettings.limit}`;
    candidates.push(Object.freeze({ artifact, encodedContributions: metadata.encodedContributions, configuredSettings,
      description: Object.freeze({ generationId,
        closureId, contract: reviewInvocationContract,
        profile: "cooperative-operation-v1" as const }) }));
  }
  const [initial, replacement, incompatible] = candidates;
  assert.ok(initial && replacement && incompatible);
  assert.notEqual(initial.artifact.facts.digest, replacement.artifact.facts.digest,
    "A and B must be separately packed implementations, not a configuration-only replay");
  return { initial, replacement, incompatible, candidates };
}

export function selectCandidate(candidates: readonly CapturedReviewCandidate[], requested: CandidateDescription) {
  const selected = candidates.find(value => value.description.generationId === requested.generationId);
  if (selected === undefined || selected.description.closureId !== requested.closureId ||
    selected.description.contract.id !== requested.contract.id || selected.description.contract.revision !== requested.contract.revision ||
    selected.description.profile !== requested.profile) throw new Error("unselected-review-candidate");
  return selected;
}

function admitReviewCandidate(selected: CapturedReviewCandidate): { readonly ok: true; readonly settings: ReviewSettings }
  | { readonly ok: false; readonly reason: string } {
  const result = qualifyCandidate(selected.encodedContributions, points);
  if (!result.ok) return { ok: false, reason: result.reason };
  const rule = result.selected.find(value => value.id === "document/title-length");
  const quota = result.selected.find(value => value.id === "account/review-budget");
  if (result.selected.length !== 2 || rule === undefined || quota === undefined || !rule.required || !quota.required ||
    rule.operation !== "add" || quota.operation !== "add" || rule.extensionPoint.id !== reviewPoint.id ||
    quota.extensionPoint.id !== quotaPoint.id || !reviewSettings(rule.payload) || !quotaSettings(quota.payload)) {
    return { ok: false, reason: "unsupported-review-rule-profile" };
  }
  return { ok: true, settings: selected.configuredSettings ?? rule.payload };
}

export function reviewConfiguration(candidate: CapturedReviewCandidate): ReviewSettings {
  const admitted = admitReviewCandidate(candidate);
  if (!admitted.ok) throw new Error(admitted.reason);
  return admitted.settings;
}

export function reviewCompatibility(candidates: readonly CapturedReviewCandidate[]): CompatibilityPort {
  return { check: ({ candidate }) => {
    if (candidate.contract.id !== reviewInvocationContract.id || candidate.contract.revision !== reviewInvocationContract.revision) {
      return { status: "refused", reason: "unsupported-review-invocation-contract" };
    }
    const result = admitReviewCandidate(selectCandidate(candidates, candidate));
    return result.ok ? { status: "compatible" } : { status: "refused", reason: result.reason };
  } };
}
