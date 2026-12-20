import { createHash } from "node:crypto";
import { artifactPlannerPolicy, readReleaseManifest, type LockEntry, type PlanResult, type Release } from "@extension-foundation/artifact-planner";
import type { ArtifactRequest, VerifiedNodeArtifact } from "@extension-foundation/node-artifact";
import { projectReviewArtifactBinding, projectReviewCapability, projectReviewCompositionProfile, projectReviewInvocationContract,
  projectQuotaArtifactBinding, projectQuotaCapability, projectQuotaCompositionProfile, projectQuotaInvocationContract,
  type ProjectArtifactBinding, type ProjectBasis, type ProjectConfiguration, type ProjectInstallation,
  type ProjectInventoryRequest, type ProjectMultiSelectionRequest, type ProjectPlanningInput, type ProjectQuotaCandidate,
  type ProjectQuotaSelection, type ProjectReviewCandidate, type ProjectSelectedArtifact, type ProjectSelection,
  type ProjectSelectionRequest } from "./project-contracts.js";
import { projectContributionRequirements, projectQuotaConfiguration, projectQuotaExtensions, projectReviewConfiguration, projectReviewExtensions, projectReviewOnlyExtensions, readProjectReviewMetadata } from "./project-metadata.js";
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
    pointBindings: Object.freeze(plan.pointBindings.map(binding => Object.freeze({ ...binding,
      consumer: Object.freeze({ ...binding.consumer }), requirement: Object.freeze({ ...binding.requirement,
        owner: Object.freeze({ ...binding.requirement.owner }) }),
      ...(binding.provider === undefined ? {} : { provider: Object.freeze({ ...binding.provider }) }) }))),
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

/** Capture the complete eligible universe once and retain the actual planner result. No evaluation here. */
async function selectProjectInventory(input: ProjectInventoryRequest, basis: Pick<ProjectBasis, "installation" | "basisId">,
  allowedRoles: readonly ProjectArtifactBinding["role"][]) {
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
    if (!allowedRoles.includes(binding.role)) throw new Error("unsupported-project-artifact-binding");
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
  // IDs are solver names. This Host admits exactly one authenticated publisher per name.
  const publishers = new Map<string, string>();
  for (const value of captured) {
    const previous = publishers.get(value.release.id);
    if (previous !== undefined && previous !== value.release.publisher) throw new Error("project-publisher-namespace-collision");
    publishers.set(value.release.id, value.release.publisher);
    const metadata = readProjectReviewMetadata(value.artifact, value.release.id);
    const requirements = projectContributionRequirements(metadata.encodedContributions);
    const key = (requirement: { readonly contributionId: string; readonly owner: unknown; readonly point: string; readonly revision: number;
      readonly operation: string; readonly dataContract: string; readonly dataRevision: number; readonly optional: boolean }) =>
      JSON.stringify([requirement.contributionId, requirement.owner, requirement.point, requirement.revision, requirement.operation,
        requirement.dataContract, requirement.dataRevision, requirement.optional]);
    if (JSON.stringify(value.release.pointRequirements.map(key).sort()) !== JSON.stringify(requirements.map(key).sort()))
      throw new Error("project-contribution-metadata-mismatch");
  }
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
  return { selectedPlan, selected };
}

function projection(plan: ProjectSelection["plan"], selected: readonly Captured[]): readonly ProjectSelectedArtifact[] {
  const coordinates = new Map(selected.map(value => [coordinate(value.release), value]));
  return Object.freeze(plan.entries.filter(entry => coordinates.has(coordinate(entry))).map(entry => {
    const value = coordinates.get(coordinate(entry))!;
    return Object.freeze({ entry, role: value.binding.role, artifact: value.artifact });
  }));
}

function requireInertBase(dependency: Captured) {
  const inert = readProjectReviewMetadata(dependency.artifact, dependency.release.id);
  if (!supportedRequirements(dependency.release) || inert.requiredDigest !== null || inert.encodedContributions !== "[]" ||
      dependency.release.requires.length !== 0 || dependency.release.pointOffers.length !== 0 || dependency.release.pointRequirements.length !== 0) {
    throw new Error("unsupported-project-artifact-only-profile");
  }
}

function requireProviderDependency(provider: Captured, dependency: Captured | undefined, requiredDigest: string | null) {
  if (requiredDigest !== (dependency?.artifact.facts.digest ?? null) ||
      provider.release.requires.length !== (dependency === undefined ? 0 : 1) ||
      provider.release.requires.some(requirement => requirement.id !== dependency?.release.id)) {
    throw new Error("project-dependency-binding-mismatch");
  }
}

function requireExtensions(provider: Captured, extensions: typeof projectReviewExtensions) {
  if (!supportedRequirements(provider.release) || provider.release.pointOffers.length !== 0 || provider.release.pointRequirements.length !== extensions.length ||
      extensions.some(expected => !provider.release.pointRequirements.some(actual =>
        actual.contributionId === expected.contributionId && actual.point === expected.point && actual.revision === expected.revision && actual.operation === expected.operation &&
        actual.owner.kind === "host" && actual.dataContract === expected.dataContract &&
        actual.dataRevision === expected.dataRevision && actual.optional === expected.optional))) {
    throw new Error("unsupported-project-review-profile");
  }
}

function requireArtifactBinding(provider: Captured, binding: { readonly contract: string; readonly revision: number; readonly loader: string }) {
  const facts = provider.artifact.facts;
  if (facts.contract !== binding.contract || facts.revision !== binding.revision || facts.loader !== binding.loader)
    throw new Error("unsupported-project-artifact-profile");
}

function reviewSelection(basis: ProjectBasis, generationId: string, selectedPlan: ProjectSelection["plan"],
  selected: readonly Captured[], reviewOnly = false): ProjectSelection {
  const providers = selected.filter(value => value.binding.role === "review");
  const dependencies = selected.filter(value => value.binding.role === "artifact-only");
  if (providers.length !== 1 || dependencies.length > 1) throw new Error("unsupported-project-selection");
  const provider = providers[0];
  if (provider === undefined) throw new Error("unsupported-project-selection");
  requireExtensions(provider, reviewOnly ? projectReviewOnlyExtensions : projectReviewExtensions);
  const metadata = readProjectReviewMetadata(provider.artifact, provider.release.id);
  const dependency = dependencies[0];
  if (dependency !== undefined) requireInertBase(dependency);
  requireProviderDependency(provider, dependency, metadata.requiredDigest);
  requireArtifactBinding(provider, projectReviewArtifactBinding);
  const selectedArtifacts = projection(selectedPlan, selected);
  const closureId = digest(JSON.stringify({ profile: reviewOnly ? "project-multi-review-closure/v1" : "project-review-selection/v1", basis: basis.basisId,
    // A multi-domain closure must not change solely because an unrelated root changed.
    ...(reviewOnly ? {} : { canonicalPlan: selectedPlan.canonical }),
    bindings: selectedArtifacts.map(value => ({ entry: value.entry, role: value.role })),
    artifactBinding: projectReviewArtifactBinding, capability: projectReviewCapability,
    composition: projectReviewCompositionProfile, invocation: projectReviewInvocationContract }));
  const candidate: ProjectReviewCandidate = Object.freeze({ artifact: provider.artifact,
    encodedContributions: metadata.encodedContributions, configuredSettings: basis.configuration.review,
    ...(reviewOnly ? { contributionProfile: "review-only" as const } : {}),
    description: Object.freeze({ generationId, closureId, contract: projectReviewInvocationContract,
      profile: "cooperative-operation-v1" as const }) });
  projectReviewConfiguration(candidate);
  return Object.freeze({ ...basis, plan: selectedPlan, candidate, selectedArtifacts });
}

/** The existing paired Review profile retains its exact single-domain closure identity. */
export async function selectProjectReview(input: ProjectSelectionRequest): Promise<ProjectSelection> {
  const basis = captureProjectBasis(input.installation, input.configuration);
  const generationId = identity(input.generationId);
  const { selectedPlan, selected } = await selectProjectInventory(input, basis, ["review", "artifact-only"]);
  return reviewSelection(basis, generationId, selectedPlan, selected);
}

/** One installation plan, two explicit independently replaceable domains sharing one inert artifact. */
export async function selectProjectReviewAndQuota(input: ProjectMultiSelectionRequest): Promise<{
  readonly plan: ProjectSelection["plan"]; readonly review: ProjectSelection; readonly quota: ProjectQuotaSelection;
}> {
  const review = captureProjectBasis(input.review.installation, input.review.configuration);
  const quota = captureProjectBasis(input.quota.installation, input.quota.configuration);
  const reviewGeneration = identity(input.review.generationId);
  const quotaGeneration = identity(input.quota.generationId);
  const currentReview = input.review.currentBasis;
  const currentQuota = input.quota.currentBasis;
  const ri = review.installation;
  const qi = quota.installation;
  if (ri.domainId === qi.domainId || ri.installationId !== qi.installationId || ri.scope !== qi.scope ||
      ri.target !== qi.target || quota.configuration.review !== undefined) throw new Error("invalid-project-multi-domain");
  const basisId = digest(JSON.stringify(["project-multi-basis/v1", review.basisId, quota.basisId]));
  const { selectedPlan, selected } = await selectProjectInventory({ ...input, currentBasis: () =>
    currentReview() === review.basisId && currentQuota() === quota.basisId ? basisId : "" },
  { installation: ri, basisId }, ["review", "quota", "artifact-only"]);
  const quotas = selected.filter(value => value.binding.role === "quota");
  const reviews = selected.filter(value => value.binding.role === "review");
  const bases = selected.filter(value => value.binding.role === "artifact-only");
  const provider = quotas[0];
  const base = bases[0];
  if (quotas.length !== 1 || reviews.length !== 1 || bases.length !== 1 || provider === undefined || base === undefined ||
      selected.length !== 3 || selectedPlan.optional.length !== 0) throw new Error("unsupported-project-multi-selection");
  requireInertBase(base);
  requireExtensions(provider, projectQuotaExtensions);
  const metadata = readProjectReviewMetadata(provider.artifact, provider.release.id);
  requireProviderDependency(provider, base, metadata.requiredDigest);
  requireArtifactBinding(provider, projectQuotaArtifactBinding);
  const quotaArtifacts = projection(selectedPlan, [base, provider]);
  const quotaClosure = digest(JSON.stringify({ profile: "project-multi-quota-closure/v1", basis: quota.basisId,
    bindings: quotaArtifacts.map(value => ({ entry: value.entry, role: value.role })),
    artifactBinding: projectQuotaArtifactBinding, capability: projectQuotaCapability,
    composition: projectQuotaCompositionProfile, invocation: projectQuotaInvocationContract }));
  const candidate: ProjectQuotaCandidate = Object.freeze({ artifact: provider.artifact, encodedContributions: metadata.encodedContributions,
    description: Object.freeze({ generationId: quotaGeneration, closureId: quotaClosure,
      contract: projectQuotaInvocationContract, profile: "cooperative-operation-v1" as const }) });
  projectQuotaConfiguration(candidate);
  return Object.freeze({ plan: selectedPlan, review: reviewSelection(review, reviewGeneration, selectedPlan,
    selected.filter(value => value.binding.role !== "quota"), true),
    quota: Object.freeze({ ...quota, plan: selectedPlan, candidate, selectedArtifacts: quotaArtifacts }) });
}
