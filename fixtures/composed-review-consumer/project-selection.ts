import { createHash } from "node:crypto";
import { artifactPlannerPolicy, readReleaseManifest, type LockEntry, type PlanResult, type Release } from "@extension-foundation/artifact-planner";
import type { ArtifactRequest, VerifiedNodeArtifact } from "@extension-foundation/node-artifact";
import { projectReviewArtifactBinding, projectReviewCapability, projectReviewCompositionProfile, projectReviewInvocationContract,
  type ProjectArtifactBinding, type ProjectBasis, type ProjectConfiguration, type ProjectInstallation,
  type ProjectPlanningInput, type ProjectReviewCandidate, type ProjectSelectedArtifact, type ProjectSelection,
  type ProjectSelectionRequest } from "./project-contracts.js";
import { projectReviewConfiguration, projectReviewExtensions, readProjectReviewMetadata } from "./project-metadata.js";
import { reviewSettings } from "./project-review-contract.js";

const digest = (encoded: string): string => "sha256:" + createHash("sha256").update(encoded).digest("hex");
const identity = (value: string): string => {
  if (typeof value !== "string" || value.length === 0 || value.length > 256) throw new Error("invalid-project-identity");
  return value;
};
const coordinate = (entry: LockEntry): string => JSON.stringify([entry.publisher, entry.id, entry.version, entry.target, entry.digest]);
const supportedRequirements = (release: Release): boolean => release.host.length === 0 && release.peers.length === 0 &&
  release.optional.length === 0 && release.provides.length === 0 && release.permissions.length === 0;

/** Preserve the actual result while detaching it from an ordinary planner wrapper's mutable storage. */
function capturePlan(plan: Extract<PlanResult, { readonly status: "planned" }>): Extract<PlanResult, { readonly status: "planned" }> {
  return Object.freeze({ status: plan.status, canonical: plan.canonical, turns: plan.turns,
    entries: Object.freeze(plan.entries.map(entry => Object.freeze({ publisher: entry.publisher, id: entry.id,
      version: entry.version, target: entry.target, digest: entry.digest }))),
    optional: Object.freeze(plan.optional.map(binding => Object.freeze({ owner: binding.owner, capability: binding.capability,
      status: binding.status, ...(binding.provider === undefined ? {} : { provider: Object.freeze({ ...binding.provider }) }) }))),
    delta: Object.freeze(plan.delta.map(change => Object.freeze({ id: change.id, action: change.action }))) });
}

/** Synchronous snapshot, also used independently by the project's publication owner. */
export function captureProjectBasis(installation: ProjectInstallation, configuration: ProjectConfiguration): ProjectBasis {
  const capturedInstallation = Object.freeze({ domainId: identity(installation.domainId), installationId: identity(installation.installationId),
    scope: identity(installation.scope), target: identity(installation.target) });
  const review = configuration.review;
  if (review !== undefined && !reviewSettings(review)) throw new Error("invalid-project-review-configuration");
  const capturedConfiguration = Object.freeze({ desiredRevision: identity(configuration.desiredRevision),
    configurationRevision: identity(configuration.configurationRevision),
    ...(review === undefined ? {} : { review: Object.freeze({ limit: review.limit }) }) });
  const basisId = digest(JSON.stringify({ profile: "project-review-basis/v1", installation: capturedInstallation, configuration: capturedConfiguration }));
  return Object.freeze({ installation: capturedInstallation, configuration: capturedConfiguration, basisId });
}

function captureRequest(request: ArtifactRequest, installation: ProjectInstallation): ArtifactRequest {
  return Object.freeze({ repository: request.repository, digest: request.digest, transport: request.transport,
    ...(request.registryConfig === undefined ? {} : { registryConfig: request.registryConfig }),
    signatureBundle: Uint8Array.from(request.signatureBundle),
    trustedPublisher: Object.freeze({ id: request.trustedPublisher.id, publicKeyPem: request.trustedPublisher.publicKeyPem,
      keyDigest: request.trustedPublisher.keyDigest }),
    expected: Object.freeze({ target: installation.target, scope: installation.scope,
      contract: request.expected.contract, revision: request.expected.revision, loader: request.expected.loader }) });
}

interface Captured {
  readonly artifact: VerifiedNodeArtifact;
  readonly manifest: string;
  readonly release: Release;
  readonly binding: ProjectArtifactBinding;
}

/** This owner adapter captures and selects facts; GM and LMU remain the only composition/lifetime mechanisms. */
export async function selectProjectReview(input: ProjectSelectionRequest): Promise<ProjectSelection> {
  const basis = captureProjectBasis(input.installation, input.configuration);
  const generationId = identity(input.generationId);
  const currentBasis = input.currentBasis;
  const verifier = input.verifier;
  const planner = input.planner;
  const verify = verifier.verify.bind(verifier);
  const plan = planner.plan.bind(planner);
  if (input.artifacts.length === 0 || input.artifacts.length > 32 || input.bindings.length !== input.artifacts.length) {
    throw new Error("invalid-project-candidate-inventory");
  }
  const requests = input.artifacts.map(request => captureRequest(request, basis.installation));
  const bindings = input.bindings.map(binding => {
    if (binding.role !== "review" && binding.role !== "artifact-only") throw new Error("unsupported-project-artifact-binding");
    return Object.freeze({ publisher: binding.publisher, id: binding.id, version: binding.version,
      target: binding.target, digest: binding.digest, role: binding.role });
  });
  const approved = new Map(bindings.map(binding => [coordinate(binding), binding]));
  if (approved.size !== bindings.length) throw new Error("duplicate-project-artifact-binding");
  const encodedPlanning = JSON.stringify(input.planning);
  if (encodedPlanning === undefined || new TextEncoder().encode(encodedPlanning).byteLength > 65_536) {
    throw new Error("project-planning-byte-limit");
  }
  // This is a copy of trusted owner-supplied inert planner inputs, not a wire decoder for candidate code.
  const planning = JSON.parse(encodedPlanning) as ProjectPlanningInput;
  const assertCurrent = () => {
    if (currentBasis() !== basis.basisId) throw new Error("stale-project-selection-basis");
  };
  assertCurrent();
  const captures = new Map<string, Captured>();
  for (const request of requests) {
    const artifact = await verify(request);
    assertCurrent();
    const bytes = artifact.readAsset("data/release.json");
    if (bytes.byteLength > 65_536) throw new Error("project-release-byte-limit");
    const manifest = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const release = readReleaseManifest(manifest, artifact.facts.digest);
    const key = coordinate(release);
    const binding = approved.get(key);
    if (binding === undefined || captures.has(key) || release.publisher !== artifact.facts.publisher ||
        release.target !== basis.installation.target || artifact.facts.target !== basis.installation.target ||
        artifact.facts.scope !== basis.installation.scope) throw new Error("project-artifact-metadata-mismatch");
    captures.set(key, Object.freeze({ artifact, manifest, release, binding }));
  }
  if (captures.size !== approved.size) throw new Error("incomplete-project-candidate-inventory");
  const captured = [...captures.values()];
  assertCurrent();
  const planned = plan({ ...planning, policy: artifactPlannerPolicy, scope: basis.installation.scope,
    target: basis.installation.target, expectedRevision: basis.basisId, hostRevision: basis.basisId,
    releases: captured.map(value => value.release),
    manifests: Object.fromEntries(captured.map(value => [value.artifact.facts.digest, value.manifest])) });
  if (planned.status !== "planned") throw new Error("project-plan-refused:" + planned.reason);
  const selectedPlan = capturePlan(planned);
  assertCurrent();
  const selected = selectedPlan.entries.map(entry => {
    const value = captures.get(coordinate(entry));
    if (value === undefined) throw new Error("unmapped-project-selection");
    return value;
  });
  const providers = selected.filter(value => value.binding.role === "review");
  const dependencies = selected.filter(value => value.binding.role === "artifact-only");
  if (providers.length !== 1 || dependencies.length > 1) throw new Error("unsupported-project-selection");
  const provider = providers[0];
  if (provider === undefined) throw new Error("unsupported-project-selection");
  // This literal graph has no adapters for additional capabilities or permission requests.
  if (!supportedRequirements(provider.release) || provider.release.extensions.length !== projectReviewExtensions.length ||
      projectReviewExtensions.some(expected => !provider.release.extensions.some(actual =>
        actual.point === expected.point && actual.revision === expected.revision && actual.operation === expected.operation))) {
    throw new Error("unsupported-project-review-profile");
  }
  const metadata = readProjectReviewMetadata(provider.artifact, provider.release.id);
  const dependency = dependencies[0];
  if (dependency !== undefined) {
    const inert = readProjectReviewMetadata(dependency.artifact, dependency.release.id);
    if (!supportedRequirements(dependency.release) || inert.requiredDigest !== null || inert.encodedContributions !== "[]" ||
        dependency.release.requires.length !== 0 || dependency.release.extensions.length !== 0) {
      throw new Error("unsupported-project-artifact-only-profile");
    }
  }
  if (metadata.requiredDigest !== (dependency?.artifact.facts.digest ?? null) ||
      provider.release.requires.length !== dependencies.length ||
      provider.release.requires.some(requirement => requirement.id !== dependency?.release.id)) {
    throw new Error("project-dependency-binding-mismatch");
  }
  const artifactFacts = provider.artifact.facts;
  if (artifactFacts.contract !== projectReviewArtifactBinding.contract || artifactFacts.revision !== projectReviewArtifactBinding.revision ||
      artifactFacts.loader !== projectReviewArtifactBinding.loader) throw new Error("unsupported-project-artifact-profile");
  const selectedArtifacts: readonly ProjectSelectedArtifact[] = Object.freeze(selectedPlan.entries.map((entry, index) => {
    const value = selected[index];
    if (value === undefined) throw new Error("unmapped-project-selection");
    return Object.freeze({ entry, role: value.binding.role, artifact: value.artifact });
  }));
  const closureId = digest(JSON.stringify({ profile: "project-review-selection/v1", basis: basis.basisId,
    canonicalPlan: selectedPlan.canonical, bindings: selectedArtifacts.map(value => ({ entry: value.entry, role: value.role })),
    artifactBinding: projectReviewArtifactBinding, capability: projectReviewCapability,
    composition: projectReviewCompositionProfile, invocation: projectReviewInvocationContract }));
  const candidate: ProjectReviewCandidate = Object.freeze({ artifact: provider.artifact,
    encodedContributions: metadata.encodedContributions, configuredSettings: basis.configuration.review,
    description: Object.freeze({ generationId, closureId, contract: projectReviewInvocationContract,
      profile: "cooperative-operation-v1" as const }) });
  projectReviewConfiguration(candidate);
  return Object.freeze({ ...basis, plan: selectedPlan, candidate, selectedArtifacts });
}
