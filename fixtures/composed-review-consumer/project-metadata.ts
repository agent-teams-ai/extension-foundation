import { contributionsForBinding, matchPointContributions, type OwnerExtensionPoint } from "@extension-foundation/core";
import type { VerifiedNodeArtifact } from "@extension-foundation/node-artifact";
import type { ProjectQuotaCandidate, ProjectReviewCandidate } from "./project-contracts.js";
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
  contributionId: point.id === reviewPoint.id ? "document/title-length" : "account/review-budget",
  owner: Object.freeze({ kind: "host" as const }), point: point.id, revision: point.revision, operation: contract.operation,
  dataContract: contract.id, dataRevision: contract.revision, optional: false,
}))));
export const projectReviewOnlyExtensions = Object.freeze(projectReviewExtensions.filter(value => value.point === reviewPoint.id));
export const projectQuotaExtensions = Object.freeze(projectReviewExtensions.filter(value => value.point === quotaPoint.id));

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
  const reviewOnly = candidate.contributionProfile === "review-only";
  const admitted = matchPointContributions(contributions, reviewOnly ? [reviewPoint] : points);
  if (!admitted.ok) throw new Error("project-contribution-refused:" + admitted.reason);
  const rule = contributionsForBinding(admitted.selected, reviewPoint, reviewPoint.contracts[0])
    .find(value => value.id === "document/title-length");
  const quota = contributionsForBinding(admitted.selected, quotaPoint, quotaPoint.contracts[0])
    .find(value => value.id === "account/review-budget");
  if (admitted.selected.length !== (reviewOnly ? 1 : 2) || rule === undefined ||
      !rule.required ||
      (reviewOnly ? !Array.isArray(contributions) || contributions.length !== 1 : quota === undefined || !quota.required)) {
    throw new Error("unsupported-project-review-profile");
  }
  if (candidate.configuredSettings !== undefined && !reviewSettings(candidate.configuredSettings)) {
    throw new Error("invalid-project-review-configuration");
  }
  return candidate.configuredSettings ?? rule.payload;
}

/** The quota domain owns its own semantic declaration, not a Review capability or effect grant. */
export function projectQuotaConfiguration(candidate: ProjectQuotaCandidate): QuotaSettings {
  const contributions: unknown = JSON.parse(candidate.encodedContributions);
  const admitted = matchPointContributions(contributions, [quotaPoint]);
  if (!admitted.ok) throw new Error("project-contribution-refused:" + admitted.reason);
  const quota = contributionsForBinding(admitted.selected, quotaPoint, quotaPoint.contracts[0])[0];
  if (!Array.isArray(contributions) || contributions.length !== 1 || admitted.selected.length !== 1 ||
      quota === undefined || quota.id !== "account/review-budget" || !quota.required) throw new Error("unsupported-project-quota-profile");
  return quota.payload;
}

/** Derive planner facts from the admitted immutable contribution coordinates, never from executable exports. */
export function projectContributionRequirements(encoded: string) {
  const values: unknown = JSON.parse(encoded);
  // An inert artifact-only dependency has no contribution bindings to admit.
  if (Array.isArray(values) && values.length === 0) return Object.freeze([]);
  const admitted = matchPointContributions(values, points);
  if (!admitted.ok) throw new Error("project-contribution-refused:" + admitted.reason);
  return Object.freeze([...admitted.selected.map(value => ({ ...value, optional: !value.required })),
    ...admitted.omitted.map(value => ({ ...value, optional: true }))].map(value => Object.freeze({
    contributionId: value.id, owner: Object.freeze({ kind: "host" as const }), point: value.extensionPoint.id,
    revision: value.extensionPoint.revision, operation: value.operation,
    dataContract: value.contract.id, dataRevision: value.contract.revision, optional: value.optional,
  })));
}
