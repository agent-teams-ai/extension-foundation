import { matchPointContributions, type OwnerExtensionPoint } from "@extension-foundation/core";

/** Bounded, synthetic TEST facts for the existing authoring kit; no model or Host SDK. */
export const titleAuthoringProfile = "title-rule-authoring-test-v1";
export interface AuthoringPointFact {
  readonly id: string;
  readonly revision: number;
  readonly operation: "add";
  readonly dataContract: string;
  readonly dataRevision: number;
  readonly publisher: string;
  readonly releaseDigest: string;
  readonly target: string;
  readonly purpose: "review-check" | "title-rule";
  readonly contractDigest: string;
}
export interface AuthoringSnapshot {
  readonly profile: typeof titleAuthoringProfile;
  readonly scope: string;
  readonly revision: string;
  readonly source: "selected-release";
  readonly complete: boolean;
  readonly points: readonly AuthoringPointFact[];
  readonly configuration: "existing-setting" | "new-rule-required";
}
export interface AuthoringReadRequest {
  readonly scope: string;
  readonly revision: string;
  readonly operation: "discover" | "describe";
  readonly point?: string;
}
export type AuthoringReason = "scope-denied" | "stale-snapshot" | "incomplete-snapshot" |
  "point-unavailable" | "revision-incompatible" | "target-incompatible" | "execution-unavailable" |
  "invalid-metadata" | "unknown-outcome";
const actions: Readonly<Record<AuthoringReason, string>> = {
  "scope-denied": "Request TEST access from the scope owner.",
  "stale-snapshot": "Read a fresh snapshot and repeat preview from its revision.",
  "incomplete-snapshot": "Obtain complete facts for this scope; absence is not established.",
  "point-unavailable": "Ask the point owner for an extension point; do not bypass the contract.",
  "revision-incompatible": "Adapt only your rule to the selected owner's exact contract revision.",
  "target-incompatible": "Choose one qualified target for the complete selected chain.",
  "execution-unavailable": "Wait for the qualified TEST runtime and its exact image identity.",
  "invalid-metadata": "Correct your declaration using the selected owner's contract constructor.",
  "unknown-outcome": "Inspect the original operation receipt; do not repeat the action.",
};

/** Only allowlisted reasons and remediation leave this boundary; raw logs never enter it. */
export function explainAuthoringRefusal(reason: AuthoringReason, owner: "host" | "contract" | "runtime") {
  return Object.freeze({ status: "refused" as const, reason, owner, next: actions[reason] });
}

/** Read a bounded complete snapshot, without installing, importing or running candidate code. */
export function readAuthoringFacts(snapshot: AuthoringSnapshot, request: AuthoringReadRequest) {
  // Scope is checked before freshness or the contents, so a denied caller learns no facts.
  if (snapshot.scope !== request.scope) return explainAuthoringRefusal("scope-denied", "host");
  if (snapshot.revision !== request.revision) return explainAuthoringRefusal("stale-snapshot", "host");
  if (!snapshot.complete) return explainAuthoringRefusal("incomplete-snapshot", "host");
  const text = (value: string) => typeof value === "string" && value.length > 0 && value.length <= 128;
  const digest = (value: string) => /^sha256:[a-f0-9]{64}$/u.test(value);
  const revision = (value: number) => Number.isSafeInteger(value) && value > 0;
  if (snapshot.points.length > 64 || !text(snapshot.scope) || !digest(snapshot.revision) ||
      snapshot.points.some(point => !text(point.id) || !text(point.dataContract) || !text(point.publisher) ||
        !text(point.target) || !digest(point.releaseDigest) || !digest(point.contractDigest) ||
        !revision(point.revision) || !revision(point.dataRevision))) throw new Error("authoring.snapshot-budget");
  const selected = snapshot.points.filter(point => request.operation === "discover"
    ? point.purpose === "title-rule" : point.id === request.point);
  if (selected.length === 0) return explainAuthoringRefusal("point-unavailable", "contract");
  return Object.freeze({ status: "known" as const, profile: snapshot.profile, scope: snapshot.scope,
    revision: snapshot.revision, source: snapshot.source, complete: true as const,
    installation: "not-checked" as const,
    recommendation: snapshot.configuration === "existing-setting" ? "configure-existing-rule" as const : "author-own-rule" as const,
    points: Object.freeze(selected.map(point => Object.freeze({
      id: point.id, revision: point.revision, operation: point.operation,
      dataContract: point.dataContract, dataRevision: point.dataRevision,
      publisher: point.publisher, releaseDigest: point.releaseDigest, target: point.target,
      purpose: point.purpose, contractDigest: point.contractDigest,
    }))) });
}

/**
 * Preserve the distinction between a declaration preview and execution. The
 * caller supplies the trusted owner descriptors, never a candidate validator.
 * This finite adapter does not resolve versions, build a graph, or authorize work.
 */
export function previewAuthoringCandidate(snapshot: AuthoringSnapshot, request: {
  readonly scope: string; readonly revision: string; readonly point: string;
  readonly pointRevision: number; readonly contractRevision: number;
  readonly releaseDigest: string; readonly target: string; readonly artifactDigest: string;
}, metadata: unknown, owners: readonly OwnerExtensionPoint<unknown>[]) {
  const known = readAuthoringFacts(snapshot, { scope: request.scope, revision: request.revision,
    operation: "describe", point: request.point });
  if (known.status !== "known") return known;
  const point = known.points.find(value => value.revision === request.pointRevision &&
    value.dataRevision === request.contractRevision && value.releaseDigest === request.releaseDigest);
  if (point === undefined) return explainAuthoringRefusal("revision-incompatible", "contract");
  if (point.target !== request.target) return explainAuthoringRefusal("target-incompatible", "host");
  const admission = matchPointContributions(metadata, owners);
  if (!admission.ok) return Object.freeze({ ...explainAuthoringRefusal("invalid-metadata", "contract"),
    cause: admission.reason });
  const row = admission.selected[0];
  if (admission.selected.length !== 1 || row === undefined || row.extensionPoint.id !== point.id ||
      row.extensionPoint.revision !== point.revision || row.contract.id !== point.dataContract ||
      row.contract.revision !== point.dataRevision || row.operation !== point.operation) {
    return explainAuthoringRefusal("invalid-metadata", "contract");
  }
  if (!/^sha256:[a-f0-9]{64}$/u.test(request.artifactDigest)) throw new Error("authoring.invalid-artifact-digest");
  return Object.freeze({ status: "previewed" as const, scope: known.scope, revision: known.revision,
    artifactDigest: request.artifactDigest, ownerRelease: point.releaseDigest, target: point.target,
    metadata: "admitted" as const, execution: "not-checked" as const, installation: "not-applied" as const,
    next: "try-in-qualified-test" as const });
}
