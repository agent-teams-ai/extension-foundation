import { matchPointContributions, type OwnerExtensionPoint } from "@extension-foundation/core";
import type { VerifiedNodeArtifact } from "@extension-foundation/node-artifact";
import type { ProjectReviewCandidate } from "./project-contracts.js";
import { quotaSettings, reviewSettings, type QuotaSettings, type ReviewSettings } from "./project-review-contract.js";

const reviewPoint = {
  id: "document/review", revision: 1, contracts: [
    { operation: "add", id: "document/review-rule", revision: 1, validate: reviewSettings },
  ],
} as const satisfies OwnerExtensionPoint<ReviewSettings>;
const quotaPoint = {
  id: "scheduler/admission", revision: 1, contracts: [
    { operation: "add", id: "scheduler/quota", revision: 5, validate: quotaSettings },
  ],
} as const satisfies OwnerExtensionPoint<QuotaSettings>;
const points = [reviewPoint, quotaPoint] as const;
export const projectReviewExtensions = Object.freeze(points.flatMap(point => point.contracts.map(contract => Object.freeze({
  point: point.id, revision: point.revision, operation: contract.operation,
}))));

/** One bounded owner carrier. Only EF performs contribution compatibility and payload admission. */
export function readProjectReviewMetadata(artifact: VerifiedNodeArtifact, pluginId: string) {
  const bytes = artifact.readAsset("data/labels.json");
  if (bytes.byteLength > 65_536) throw new Error("project-metadata-byte-limit");
  const encoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const value: unknown = JSON.parse(encoded);
  if (typeof value !== "object" || value === null || Array.isArray(value) ||
      Object.keys(value).sort().join(",") !== "contributions,pluginId,requiredDigest" ||
      !("pluginId" in value) || value.pluginId !== pluginId || !("requiredDigest" in value) ||
      !(value.requiredDigest === null || typeof value.requiredDigest === "string" && /^sha256:[a-f0-9]{64}$/u.test(value.requiredDigest)) ||
      !("contributions" in value) || JSON.stringify(value) !== encoded) {
    throw new Error("invalid-project-review-metadata");
  }
  const encodedContributions = JSON.stringify(value.contributions);
  if (encodedContributions === undefined) throw new Error("invalid-project-review-metadata");
  return Object.freeze({ requiredDigest: value.requiredDigest, encodedContributions });
}

export function projectReviewConfiguration(candidate: ProjectReviewCandidate): ReviewSettings {
  const contributions: unknown = JSON.parse(candidate.encodedContributions);
  const admitted = matchPointContributions(contributions, points);
  if (!admitted.ok) throw new Error("project-contribution-refused:" + admitted.reason);
  const rule = admitted.selected.find(value => value.id === "document/title-length");
  const quota = admitted.selected.find(value => value.id === "account/review-budget");
  if (admitted.selected.length !== 2 || rule === undefined || quota === undefined ||
      !rule.required || !quota.required || rule.operation !== "add" || quota.operation !== "add" ||
      rule.extensionPoint.id !== "document/review" || quota.extensionPoint.id !== "scheduler/admission" ||
      !reviewSettings(rule.payload) || !quotaSettings(quota.payload)) {
    throw new Error("unsupported-project-review-profile");
  }
  if (candidate.configuredSettings !== undefined && !reviewSettings(candidate.configuredSettings)) {
    throw new Error("invalid-project-review-configuration");
  }
  return candidate.configuredSettings ?? rule.payload;
}
