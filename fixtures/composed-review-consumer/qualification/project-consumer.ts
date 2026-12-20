import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { open, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { artifactPlannerPolicy, createArtifactPlanner, readReleaseManifest } from "@extension-foundation/artifact-planner";
import { createNodeArtifactVerifier, type ArtifactRequest, type NodeArtifactTools, type NodeArtifactVerifier } from "@extension-foundation/node-artifact";
import type { CandidateDescription, InvocationOutcome, UpdateHandle } from "live-module-updates";
import { projectContributionRequirements, readProjectReviewMetadata, captureProjectBasis, createNativeReviewBudget, createProjectAuthority, createProjectQuotaHost, createProjectQuotaPorts,
  createProjectReviewHost, createProjectReviewOwner, createProjectReviewPorts, invocationBarriers, selectProjectReview, selectProjectReviewAndQuota, type NativeReviewRecord, type ProjectArtifactBinding,
  type ProjectConfiguration, type ProjectInstallation, type ProjectPlanningInput, type ProjectReviewEnvironment,
  type ProjectReviewRuntime, type ProjectSelection, type ProjectQuotaSelection } from "./project-entry.js";

export interface ProjectSignedInput extends Omit<ArtifactRequest, "signatureBundle"> {
  readonly signatureBytes: readonly number[];
}
export interface ProjectReviewInputs {
  readonly tools: NodeArtifactTools;
  readonly stagingRoot: string;
  /** A fresh caller-owned native parent; borrowed data is deliberately kept after Host removal. */
  readonly directory: string;
  readonly optionalMetadata: ProjectSignedInput;
  readonly base: ProjectSignedInput;
  readonly initial: ProjectSignedInput;
  readonly replacement: ProjectSignedInput;
  readonly bindings: readonly ProjectArtifactBinding[];
  readonly compatibility: { readonly source: string; readonly executable: string; readonly declarations: string;
    readonly previousSignedArtifact: string; readonly authorArchive: string; readonly semanticContractArchive: string };
  readonly multi: { readonly initial: ProjectSignedInput; readonly replacement: ProjectSignedInput; readonly quota: ProjectSignedInput;
    readonly bindings: readonly ProjectArtifactBinding[] };
  readonly sharedUpdate: { readonly base: ProjectSignedInput; readonly review: ProjectSignedInput; readonly quota: ProjectSignedInput;
    readonly mismatchedReview: ProjectSignedInput; readonly bindings: readonly ProjectArtifactBinding[] };
}
interface ReviewResult { readonly finding: string | null; readonly published: boolean }

function returned(outcome: InvocationOutcome<ReviewResult>, generationId: string, finding: string | null, published = false) {
  assert.equal(outcome.status, "returned");
  if (outcome.status !== "returned") throw new Error("project-invocation-did-not-return", { cause: outcome });
  assert.equal(outcome.generationId, generationId);
  assert.deepEqual(outcome.value, { finding, published });
  return outcome.value;
}

function start(runtime: ProjectReviewRuntime, attemptId: string, candidate: CandidateDescription): UpdateHandle {
  const result = runtime.startUpdate({ attemptId, candidate });
  assert.equal(result.status, "started");
  return result.handle;
}

async function closedFiles(records: readonly NativeReviewRecord[]) {
  for (const record of records) {
    assert.equal(record.file.fd, -1);
    assert.equal(record.releases, 1);
    assert.equal(record.closeAttempts, 1);
    await assert.rejects(record.file.stat(), { code: "EBADF" });
  }
}

async function entered(gate: Promise<void>, operation: Promise<unknown>, reason: string) {
  await Promise.race([gate, operation.then(() => { throw new Error(reason); })]);
}

/** Observe two distinct signed capabilities through the actual separate LMU/GM lifecycles. */
async function observeMultiLifecycle(first: { readonly review: ProjectSelection; readonly quota: ProjectQuotaSelection },
  second: { readonly review: ProjectSelection; readonly quota: ProjectQuotaSelection }, environment: ProjectReviewEnvironment) {
  const barriers = invocationBarriers();
  const budget = createNativeReviewBudget(3);
  const reviewRecords: NativeReviewRecord[] = [];
  const quotaRecords: NativeReviewRecord[] = [];
  const reviewObservations = { evaluations: 0, effects: 0 };
  const quotaObservations = { evaluations: 0, effects: 0 };
  const reviewOwner = createProjectReviewOwner(first.review);
  const quotaOwner = createProjectAuthority(first.quota);
  const selected = new Map([first.review, second.review].map(value => [value.candidate.description.generationId, value]));
  const reviewPorts = createProjectReviewPorts(description => selected.get(description.generationId), reviewOwner,
    { ...environment, budget, records: reviewRecords, observations: reviewObservations, beforeInvoke: barriers.beforeInvoke });
  const quotaPorts = createProjectQuotaPorts(() => first.quota, quotaOwner,
    { ...environment, budget, records: quotaRecords, observations: quotaObservations, beforeInvoke: barriers.beforeInvoke });
  const reviewHost = createProjectReviewHost({ initial: first.review, authority: reviewOwner.authority, ...reviewPorts });
  const quotaHost = createProjectQuotaHost({ initial: first.quota, authority: quotaOwner.authority, ...quotaPorts });
  const pending: Promise<unknown>[] = [];
  const quotaResult = { status: "returned", generationId: "quota-A", value: { allowed: true, free: 1 } };
  try {
    const review = await reviewHost.start();
    returned(await review.invoke({ title: "123456789" }), "multi-A", null);
    // Add an independently owned domain while Review is already serving.
    const quota = await quotaHost.start();
    assert.deepEqual(await quota.invoke({ queue: "review", occupied: 7 }), quotaResult);
    const originalQuotaHead = quotaOwner.authority.read().head;
    const originalQuotaFile = quotaRecords[0];
    assert.ok(originalQuotaFile && originalQuotaFile.file.fd >= 0);
    reviewOwner.setDesired(second.review);
    reviewOwner.setGrant(true);
    const held = barriers.arm("multi-A");
    const old = review.invoke({ title: "x".repeat(90), publish: true });
    pending.push(old);
    await entered(held.entered, old, "multi-review-completed-before-barrier");
    const update = start(review, "multi-review-replace", second.review.candidate.description);
    pending.push(update.completion);
    assert.equal((await update.firstPublication).status, "committed");
    assert.ok(update.inspect().holds.includes("work"));
    returned(await review.invoke({ title: "123456789", publish: true }), "multi-B", "Title length 9 exceeds 5", true);
    assert.deepEqual(await quota.invoke({ queue: "review", occupied: 7 }), quotaResult);
    assert.deepEqual(quotaOwner.authority.read().head, originalQuotaHead);
    assert.equal(quotaRecords.length, 1);
    assert.equal(quotaRecords[0], originalQuotaFile);
    assert.equal(quotaObservations.evaluations, 1);
    assert.equal(originalQuotaFile.closeAttempts, 0);
    await originalQuotaFile.file.stat();
    held.release();
    returned(await old, "multi-A", "Title length 90 exceeds 80");
    assert.equal((await update.completion).publication.status, "committed");
    await closedFiles([reviewRecords[0]!]);

    // Removing Quota drains its original admitted work while Review keeps serving.
    const quotaHeld = barriers.arm("quota-A");
    const oldQuota = quota.invoke({ queue: "review", occupied: 7 });
    pending.push(oldQuota);
    await entered(quotaHeld.entered, oldQuota, "multi-quota-completed-before-barrier");
    quotaOwner.setEnabled(false);
    const closing = quotaHost.close();
    pending.push(closing);
    assert.equal((await quota.invoke({ queue: "review", occupied: 7 })).status, "refused");
    assert.ok(originalQuotaFile.file.fd >= 0);
    returned(await review.invoke({ title: "123456789" }), "multi-B", "Title length 9 exceeds 5");
    quotaHeld.release();
    assert.deepEqual(await oldQuota, quotaResult);
    assert.equal((await closing).complete, true);
    await closedFiles(quotaRecords);
    assert.ok(reviewRecords[1]!.file.fd >= 0);
    assert.equal((await reviewHost.close()).complete, true);
    await closedFiles(reviewRecords);
    assert.equal(reviewObservations.evaluations, 2);
    assert.equal(quotaObservations.evaluations, 1);
    assert.deepEqual(reviewOwner.findings(), ["Title length 9 exceeds 5"]);
    assert.equal(budget.observed.held, 0);
    await environment.borrowed.stat();
    for (const record of [...reviewRecords, ...quotaRecords]) {
      await rm(record.path);
      await assert.rejects(stat(record.path), { code: "ENOENT" });
    }
    return { reviewEvaluations: reviewObservations.evaluations, quotaEvaluations: quotaObservations.evaluations,
      quotaHeadUnchanged: true, quotaResourceRetained: true, quotaDrained: true, reviewUsefulAfterRemoval: true,
      releasedFiles: reviewRecords.length + quotaRecords.length };
  } finally {
    barriers.releaseAll();
    await Promise.allSettled(pending);
    await Promise.allSettled([reviewHost.close(), quotaHost.close()]);
    for (const record of [...reviewRecords, ...quotaRecords]) if (record.file.fd >= 0) await record.file.close();
  }
}

function planningFor(input: ProjectReviewInputs, binding: ProjectArtifactBinding, prior?: ProjectSelection): ProjectPlanningInput {
  return {
    snapshot: "project/signed-snapshot-1", window: "project/signed-window-1", complete: true,
    plugins: [...new Set(input.bindings.map(value => value.id))], roots: [{ id: binding.id, range: `=${binding.version}` }],
    bundles: [], capabilities: [], peerBindings: {}, denied: [],
    points: [{ id: "document/review", revision: 1, operations: ["add"], dataContract: "document/review-rule", dataRevision: 1 },
      { id: "scheduler/admission", revision: 1, operations: ["add"], dataContract: "scheduler/quota", dataRevision: 5 }],
    changes: { add: prior === undefined ? [...new Set(input.bindings.map(value => value.id))] : [],
      remove: [], replace: prior === undefined ? [] : [binding.id] },
    ...(prior === undefined ? {} : { prior: { policy: artifactPlannerPolicy, scope: prior.installation.scope,
      target: prior.installation.target, entries: prior.plan.entries, pointBindings: prior.plan.pointBindings } }),
    limits: { bytes: 65_536, candidates: 8, packages: 8, edges: 16, depth: 8, turns: 512, diagnostics: 16 },
  };
}

/** Reproduce the same complete signed desired lock from retained owner inputs, including after restart. */
export function createSharedDependencySelection(input: ProjectReviewInputs,
  previous: { readonly review: ProjectSelection; readonly quota: ProjectQuotaSelection },
  planner: Awaited<ReturnType<typeof createArtifactPlanner>>, verifier: NodeArtifactVerifier) {
  const next = input.sharedUpdate;
  const inventory = [input.base, input.multi.replacement, input.multi.quota, next.base, next.review, next.quota, next.mismatchedReview];
  assert.equal(new Set(inventory.map(value => value.digest)).size, inventory.length);
  const bindings = [...input.multi.bindings, ...next.bindings].filter(binding => inventory.some(value => value.digest === binding.digest));
  assert.equal(bindings.length, inventory.length);
  const bindingFor = (digest: string) => {
    const binding = bindings.find(value => value.digest === digest);
    assert.ok(binding);
    return binding;
  };
  const reviewBasis = captureProjectBasis(previous.review.installation,
    { desiredRevision: "project/shared-dependency-3", configurationRevision: "project/shared-config-3", review: { limit: 6 } });
  const quotaBasis = captureProjectBasis(previous.quota.installation,
    { desiredRevision: "quota/shared-dependency-2", configurationRevision: "quota/shared-config-2" });
  const ids = [...new Set(bindings.map(value => value.id))].sort();
  const select = (reviewDigest: string, quotaDigest: string) => {
    const review = bindingFor(reviewDigest);
    const quota = bindingFor(quotaDigest);
    const planning = planningFor(input, review, previous.review);
    return selectProjectReviewAndQuota({
      review: { installation: reviewBasis.installation, configuration: reviewBasis.configuration,
        generationId: "shared-review-C", currentBasis: () => reviewBasis.basisId },
      quota: { installation: quotaBasis.installation, configuration: quotaBasis.configuration,
        generationId: "shared-quota-B", currentBasis: () => quotaBasis.basisId },
      artifacts: inventory.map(({ signatureBytes, ...request }) => ({ ...request, signatureBundle: Uint8Array.from(signatureBytes) })),
      bindings, planning: { ...planning, plugins: ids,
        roots: [review, quota].map(value => ({ id: value.id, range: "=" + value.version })),
        changes: { add: [], remove: [], replace: ids } }, planner, verifier,
    });
  };
  return { select, ids, inventorySize: inventory.length };
}

/** One desired signed lock, two independent generation transitions. No cross-domain atomicity claim. */
async function observeSharedDependencyUpdate(input: ProjectReviewInputs,
  previous: { readonly review: ProjectSelection; readonly quota: ProjectQuotaSelection },
  planner: Awaited<ReturnType<typeof createArtifactPlanner>>, verifier: NodeArtifactVerifier,
  environment: ProjectReviewEnvironment) {
  const next = input.sharedUpdate;
  const evaluated: string[] = [];
  let captures = 0;
  const observedVerifier: NodeArtifactVerifier = { verify: async request => {
    captures++;
    const artifact = await verifier.verify(request);
    return { ...artifact, evaluate: binding => { evaluated.push(artifact.facts.digest); return artifact.evaluate(binding); } };
  } };
  const { select, ids, inventorySize } = createSharedDependencySelection(input, previous, planner, observedVerifier);
  const barriers = invocationBarriers();
  const budget = createNativeReviewBudget(4);
  const reviewRecords: NativeReviewRecord[] = [];
  const quotaRecords: NativeReviewRecord[] = [];
  const reviewObservations = { evaluations: 0, effects: 0 };
  const quotaObservations = { evaluations: 0, effects: 0 };
  const reviewOwner = createProjectReviewOwner(previous.review);
  const quotaOwner = createProjectAuthority(previous.quota);
  const reviews = new Map([[previous.review.candidate.description.generationId, previous.review]]);
  const quotas = new Map([[previous.quota.candidate.description.generationId, previous.quota]]);
  // Observe the actual owner receiver, not an optional counter inside plugin code.
  // A stale invocation can finish successfully while its effect is denied.
  let receiverCalls = 0;
  const reviewReceiver = { isCurrent: reviewOwner.isCurrent,
    receive: (candidate: CandidateDescription, finding: string) => {
      receiverCalls++;
      const accepted = reviewOwner.receive(candidate, finding);
      if (accepted) reviewObservations.effects++;
      return accepted;
    } };
  const reviewPorts = createProjectReviewPorts(description => reviews.get(description.generationId), reviewReceiver,
    { ...environment, budget, records: reviewRecords, observations: reviewObservations, beforeInvoke: barriers.beforeInvoke });
  const quotaPorts = createProjectQuotaPorts(description => quotas.get(description.generationId), quotaOwner,
    { ...environment, budget, records: quotaRecords, observations: quotaObservations, beforeInvoke: barriers.beforeInvoke });
  const reviewHost = createProjectReviewHost({ initial: previous.review, authority: reviewOwner.authority, ...reviewPorts });
  const quotaHost = createProjectQuotaHost({ initial: previous.quota, authority: quotaOwner.authority, ...quotaPorts });
  const pending: Promise<unknown>[] = [];
  const oldQuotaResult = { status: "returned", generationId: "quota-A", value: { allowed: true, free: 1 } };
  const newQuotaResult = { ...oldQuotaResult, generationId: "shared-quota-B" };
  try {
    const review = await reviewHost.start();
    const quota = await quotaHost.start();
    const oldReviewHead = reviewOwner.authority.read();
    const oldQuotaHead = quotaOwner.authority.read();
    const retainedPlan = structuredClone(previous.review.plan);
    returned(await review.invoke({ title: "123456789" }), "multi-B", "Title length 9 exceeds 5");
    assert.deepEqual(await quota.invoke({ queue: "review", occupied: 7 }), oldQuotaResult);
    // Actual solver must refuse mutually exclusive base ranges; a valid signature alone
    // also cannot authorize a provider whose metadata binds a different base digest.
    await assert.rejects(select(next.review.digest, input.multi.quota.digest), { message: "project-plan-refused:unsatisfiable" });
    assert.equal(captures, inventorySize);
    await assert.rejects(select(next.mismatchedReview.digest, next.quota.digest), { message: "project-dependency-binding-mismatch" });
    assert.equal(captures, 2 * inventorySize);
    const selected = await select(next.review.digest, next.quota.digest);
    assert.equal(captures, 3 * inventorySize);
    assert.deepEqual(evaluated, []);
    assert.deepEqual(reviewOwner.authority.read(), oldReviewHead);
    assert.deepEqual(quotaOwner.authority.read(), oldQuotaHead);
    assert.equal(reviewRecords.length, 1); assert.equal(quotaRecords.length, 1);
    assert.deepEqual(reviewObservations, { evaluations: 1, effects: 0 });
    assert.deepEqual(quotaObservations, { evaluations: 1, effects: 0 });
    assert.equal(receiverCalls, 0);
    assert.equal(selected.review.plan, selected.plan);
    assert.equal(selected.quota.plan, selected.plan);
    assert.deepEqual(selected.plan.entries.map(value => value.digest).sort(), [next.base.digest, next.review.digest, next.quota.digest].sort());
    assert.deepEqual(selected.plan.delta.map(value => ({ id: value.id, action: value.action })).sort((a, b) => a.id.localeCompare(b.id)),
      ids.map(id => ({ id, action: "replace" })));
    assert.deepEqual(selected.review.selectedArtifacts.map(value => value.entry.digest).sort(), [next.base.digest, next.review.digest].sort());
    assert.deepEqual(selected.quota.selectedArtifacts.map(value => value.entry.digest).sort(), [next.base.digest, next.quota.digest].sort());
    assert.notEqual(selected.review.candidate.description.closureId, previous.review.candidate.description.closureId);
    assert.notEqual(selected.quota.candidate.description.closureId, previous.quota.candidate.description.closureId);
    assert.deepEqual(previous.review.plan, retainedPlan);

    reviews.set(selected.review.candidate.description.generationId, selected.review);
    quotas.set(selected.quota.candidate.description.generationId, selected.quota);
    const reviewGate = barriers.arm("multi-B");
    const quotaGate = barriers.arm("quota-A");
    reviewOwner.setGrant(true);
    const retainedReview = review.invoke({ title: "123456789", publish: true });
    const retainedQuota = quota.invoke({ queue: "review", occupied: 7 });
    pending.push(retainedReview, retainedQuota);
    await Promise.all([entered(reviewGate.entered, retainedReview, "shared-review-ended-before-barrier"),
      entered(quotaGate.entered, retainedQuota, "shared-quota-ended-before-barrier")]);

    reviewOwner.setDesired(selected.review);
    const reviewUpdate = start(review, "shared-dependency-review", selected.review.candidate.description);
    pending.push(reviewUpdate.completion);
    const reviewPublication = await reviewUpdate.firstPublication;
    assert.ok(reviewPublication.status === "committed");
    assert.deepEqual(reviewPublication.receipt.previousHead, oldReviewHead.head);
    assert.deepEqual(reviewPublication.receipt.request.candidate, selected.review.candidate.description);
    assert.deepEqual(reviewPublication.receipt.head, reviewOwner.authority.read().head);
    assert.ok(reviewUpdate.inspect().holds.includes("work"));
    // Mixed *desired lock* is forbidden, but independent live heads may temporarily
    // serve retained qualified closures during a sequential transition.
    assert.deepEqual(quotaOwner.authority.read(), oldQuotaHead);
    returned(await review.invoke({ title: "1234567", publish: true }), "shared-review-C", "Title length 7 exceeds 6", true);
    assert.equal(receiverCalls, 1); assert.equal(reviewObservations.effects, 1);
    assert.deepEqual(await quota.invoke({ queue: "review", occupied: 7 }), oldQuotaResult);

    quotaOwner.setDesired(selected.quota);
    const quotaUpdate = quota.startUpdate({ attemptId: "shared-dependency-quota", candidate: selected.quota.candidate.description });
    assert.ok(quotaUpdate.status === "started");
    pending.push(quotaUpdate.handle.completion);
    const quotaPublication = await quotaUpdate.handle.firstPublication;
    assert.ok(quotaPublication.status === "committed");
    assert.deepEqual(quotaPublication.receipt.previousHead, oldQuotaHead.head);
    assert.deepEqual(quotaPublication.receipt.request.candidate, selected.quota.candidate.description);
    assert.deepEqual(quotaPublication.receipt.head, quotaOwner.authority.read().head);
    assert.notEqual(reviewPublication.receipt.request.domainId, quotaPublication.receipt.request.domainId);
    assert.ok(quotaUpdate.handle.inspect().holds.includes("work"));
    assert.deepEqual(await quota.invoke({ queue: "review", occupied: 7 }), newQuotaResult);
    returned(await review.invoke({ title: "1234567" }), "shared-review-C", "Title length 7 exceeds 6");
    assert.deepEqual(evaluated, [next.review.digest, next.quota.digest]);
    assert.equal(budget.observed.held, 4);
    assert.equal(budget.observed.peak, 4);
    for (const old of [reviewRecords[0]!, quotaRecords[0]!]) {
      assert.equal(old.closeAttempts, 0);
      await old.file.stat();
    }
    reviewGate.release();
    quotaGate.release();
    returned(await retainedReview, "multi-B", "Title length 9 exceeds 5");
    assert.deepEqual(await retainedQuota, oldQuotaResult);
    assert.deepEqual((await reviewUpdate.completion).publication, reviewPublication);
    assert.deepEqual((await quotaUpdate.handle.completion).publication, quotaPublication);
    assert.deepEqual(previous.review.plan, retainedPlan);
    await closedFiles([reviewRecords[0]!, quotaRecords[0]!]);
    assert.equal(budget.observed.held, 2);
    assert.deepEqual(reviewOwner.findings(), ["Title length 7 exceeds 6"]);
    assert.equal(receiverCalls, 2);
    assert.deepEqual(reviewObservations, { evaluations: 2, effects: 1 });
    assert.deepEqual(quotaObservations, { evaluations: 2, effects: 0 });
    assert.equal((await reviewHost.close()).complete, true);
    assert.equal((await quotaHost.close()).complete, true);
    await closedFiles([...reviewRecords, ...quotaRecords]);
    assert.equal(budget.observed.held, 0);
    assert.equal(budget.observed.closed, 4);
    await environment.borrowed.stat();
    for (const record of [...reviewRecords, ...quotaRecords]) await rm(record.path);
    return { previous: retainedPlan.entries, next: selected.plan.entries, delta: selected.plan.delta,
      refusals: ["incompatible-version-ranges", "signed-wrong-base-digest"], captures,
      receipts: { review: reviewPublication.receipt, quota: quotaPublication.receipt },
      bothClosuresChanged: true, independentPublication: true, retainedReview: true, retainedQuota: true,
      staleEffectDenied: true, receiverCalls, acceptedEffects: reviewObservations.effects,
      inertBaseNotEvaluated: true, evaluations: evaluated, peakOwned: 4, released: 4 };
  } finally {
    barriers.releaseAll();
    await Promise.allSettled(pending);
    await Promise.allSettled([reviewHost.close(), quotaHost.close()]);
    for (const record of [...reviewRecords, ...quotaRecords]) if (record.file.fd >= 0) await record.file.close();
  }
}

/** Reuse the same complete signed inputs and literal owner selection in fresh processes. */
export async function selectMultiProjectCandidates(input: ProjectReviewInputs,
  originalBasis: ReturnType<typeof captureProjectBasis>,
  planner: Awaited<ReturnType<typeof createArtifactPlanner>>, verifier: NodeArtifactVerifier,
  quotaDomainId = "project/quota-main") {
  // Independent explicit roots share one signed dependency but not their generation identity.
  const multiInventory = [input.base, input.multi.initial, input.multi.replacement, input.multi.quota];
  const multiBinding = (digest: string) => {
    const found = input.multi.bindings.find(binding => binding.digest === digest);
    assert.ok(found);
    return found;
  };
  const multiInitial = multiBinding(input.multi.initial.digest);
  const multiReplacement = multiBinding(input.multi.replacement.digest);
  const quotaBinding = multiBinding(input.multi.quota.digest);
  const quotaInstallation = { ...originalBasis.installation, domainId: quotaDomainId };
  const quotaConfiguration = { desiredRevision: "quota/desired-1", configurationRevision: "quota/config-1" };
  const multiRequest = (binding: ProjectArtifactBinding, config: ProjectConfiguration, generationId: string, prior?: ProjectSelection): Parameters<typeof selectProjectReviewAndQuota>[0] => {
    const reviewBasis = captureProjectBasis(originalBasis.installation, config);
    const quotaBasis = captureProjectBasis(quotaInstallation, quotaConfiguration);
    const planning = planningFor(input, binding, prior);
    return { review: { installation: reviewBasis.installation, configuration: reviewBasis.configuration,
      generationId, currentBasis: () => reviewBasis.basisId }, quota: { installation: quotaBasis.installation, configuration: quotaBasis.configuration,
      generationId: "quota-A", currentBasis: () => quotaBasis.basisId },
      artifacts: multiInventory.map(({ signatureBytes, ...request }) => ({ ...request, signatureBundle: Uint8Array.from(signatureBytes) })),
      bindings: input.multi.bindings, planning: { ...planning, plugins: [...new Set(input.multi.bindings.map(value => value.id))],
        roots: [...planning.roots, { id: quotaBinding.id, range: "=1.0.0" }],
        changes: prior === undefined ? { ...planning.changes, add: [...new Set(input.multi.bindings.map(value => value.id))] } : planning.changes },
      planner, verifier };
  };
  assert.deepEqual(projectContributionRequirements("[]"), []);
  for (const malformed of ["null", "{}", "[null]"]) {
    assert.throws(() => projectContributionRequirements(malformed), /project-contribution-refused/u);
  }
  // One signed artifact keeps its optional coordinates on Hosts with and without the point.
  const { signatureBytes, ...optionalRequest } = input.optionalMetadata;
  const optionalArtifact = await verifier.verify({ ...optionalRequest, signatureBundle: Uint8Array.from(signatureBytes) });
  const optionalManifest = new TextDecoder().decode(optionalArtifact.readAsset("data/release.json"));
  const optionalRelease = readReleaseManifest(optionalManifest, optionalArtifact.facts.digest);
  const optionalRequirements = projectContributionRequirements(readProjectReviewMetadata(optionalArtifact, optionalRelease.id).encodedContributions);
  assert.deepEqual(optionalRequirements, optionalRelease.pointRequirements);
  assert.equal(optionalRequirements.length, 1);
  const optionalPlanning = { ...planningFor(input, multiInitial), plugins: [optionalRelease.id],
    roots: [{ id: optionalRelease.id, range: "=1.0.0" }], releases: [optionalRelease],
    manifests: { [optionalRelease.digest]: optionalManifest }, policy: artifactPlannerPolicy,
    scope: originalBasis.installation.scope, target: originalBasis.installation.target,
    expectedRevision: originalBasis.basisId, hostRevision: originalBasis.basisId,
    changes: { add: [optionalRelease.id], remove: [], replace: [] } };
  const optionalHostX = planner.plan({ ...optionalPlanning, points: [{ id: "document/optional-review", revision: 1,
    operations: ["add"], dataContract: "document/review-rule", dataRevision: 1 }] });
  const optionalHostY = planner.plan({ ...optionalPlanning, points: [] });
  assert.equal(optionalHostX.status, "planned");
  assert.equal(optionalHostY.status, "planned");
  if (optionalHostX.status !== "planned" || optionalHostY.status !== "planned") throw new Error("optional-metadata-planning-refused");
  assert.deepEqual(optionalHostX.entries, optionalHostY.entries);
  assert.equal(optionalHostX.pointBindings[0]?.status, "bound");
  assert.equal(optionalHostY.pointBindings[0]?.status, "absent");
  assert.equal(optionalHostY.pointBindings[0]?.reason, "point-absent");
  assert.equal(optionalHostX.pointBindings[0]?.hostRevision, originalBasis.basisId);
  assert.equal(optionalHostY.pointBindings[0]?.hostRevision, originalBasis.basisId);
  assert.equal(optionalHostY.pointBindings[0]?.requirement.contributionId, "optional/title-check");
  const initialMultiRequest = multiRequest(multiInitial, originalBasis.configuration, "multi-A");
  let rejectedCaptures = 0;
  const refusalVerifier = { verify: async (request: ArtifactRequest) => {
    rejectedCaptures++;
    return verifier.verify(request);
  } };
  await assert.rejects(selectProjectReviewAndQuota({ ...initialMultiRequest, verifier: refusalVerifier,
    quota: { ...initialMultiRequest.quota, installation: initialMultiRequest.review.installation } }), /invalid-project-multi-domain/u);
  await assert.rejects(selectProjectReviewAndQuota({ ...initialMultiRequest, verifier: refusalVerifier,
    quota: { ...initialMultiRequest.quota, currentBasis: () => "outdated" } }), /stale-project-selection-basis/u);
  assert.equal(rejectedCaptures, 0, "Invalid owner identities and outdated selection refuse before artifact capture");
  // Adapter conformance: captured metadata disagreement must stop before the solver or any evaluation.
  // P6/P7: reopen the same signed bytes, refuse old policy and tampered local identity,
  // and bind a fresh Host snapshot only after its expected revision is current.
  const optionalPrior = { policy: artifactPlannerPolicy, scope: optionalPlanning.scope,
    target: optionalPlanning.target, entries: optionalHostY.entries, pointBindings: optionalHostY.pointBindings };
  const reopenedOptional = planner.plan({ ...optionalPlanning, points: [], prior: optionalPrior,
    changes: { add: [], remove: [], replace: [] } });
  assert.equal(reopenedOptional.status, "planned");
  if (reopenedOptional.status !== "planned") throw new Error("optional-reopen-refused");
  assert.equal(reopenedOptional.canonical, optionalHostY.canonical);
  const oldPolicy = planner.plan({ ...optionalPlanning, points: [], prior: { ...optionalPrior, policy: "artifact-planner/v2" } });
  assert.equal(oldPolicy.status, "refused");
  if (oldPolicy.status !== "refused") throw new Error("old-policy-admitted");
  assert.equal(oldPolicy.reason, "unsupported-policy");
  const tamperedBinding = planner.plan({ ...optionalPlanning, points: [], prior: { ...optionalPrior,
    pointBindings: optionalPrior.pointBindings.map(binding => ({ ...binding,
      requirement: { ...binding.requirement, contributionId: "forged/contribution" } })) } });
  assert.equal(tamperedBinding.status, "refused");
  if (tamperedBinding.status !== "refused") throw new Error("tampered-prior-admitted");
  assert.equal(tamperedBinding.reason, "invalid-prior-point-bindings");
  const staleHost = planner.plan({ ...optionalPlanning, points: [], hostRevision: "host/fresh", prior: optionalPrior });
  assert.equal(staleHost.status, "refused");
  if (staleHost.status !== "refused") throw new Error("stale-host-admitted");
  assert.equal(staleHost.reason, "stale-host-revision");
  const freshHost = planner.plan({ ...optionalPlanning, points: [], expectedRevision: "host/fresh", hostRevision: "host/fresh",
    prior: optionalPrior, changes: { add: [], remove: [], replace: [] } });
  assert.equal(freshHost.status, "planned");
  if (freshHost.status !== "planned") throw new Error("fresh-host-refused");
  assert.equal(freshHost.pointBindings[0]?.hostRevision, "host/fresh");
  assert.deepEqual(freshHost.delta, []);
  let disagreementKind: "revision" | "identity" = "revision";
  let disagreementPlans = 0;
  let disagreementEvaluations = 0;
  const disagreementVerifier: NodeArtifactVerifier = { verify: async request => {
    const artifact = await verifier.verify(request);
    return { ...artifact,
      evaluate: async () => { disagreementEvaluations++; throw new Error("unexpected-metadata-evaluation"); },
      readAsset: path => {
        const bytes = artifact.readAsset(path);
        if (path !== "data/release.json" || request.digest !== input.multi.initial.digest) return bytes;
        const manifest = JSON.parse(new TextDecoder().decode(bytes));
        if (disagreementKind === "revision") manifest.pointRequirements[0].dataRevision = 99;
        else manifest.pointRequirements[0].contributionId = "forged/contribution";
        return new TextEncoder().encode(JSON.stringify(manifest));
      } };
  } };
  await assert.rejects(selectProjectReviewAndQuota({ ...initialMultiRequest, verifier: disagreementVerifier,
    planner: { plan: request => { disagreementPlans++; return planner.plan(request); } } }),
  { message: "project-contribution-metadata-mismatch" });
  disagreementKind = "identity";
  await assert.rejects(selectProjectReviewAndQuota({ ...initialMultiRequest, verifier: disagreementVerifier,
    planner: { plan: request => { disagreementPlans++; return planner.plan(request); } } }),
  { message: "project-contribution-metadata-mismatch" });
  assert.equal(disagreementPlans, 0);
  assert.equal(disagreementEvaluations, 0);
  const collisionPublisher = "publisher/namespace-collision";
  const collisionVerifier: NodeArtifactVerifier = { verify: async request => {
    const artifact = await verifier.verify(request);
    if (request.digest !== input.multi.replacement.digest) return artifact;
    return { ...artifact, facts: { ...artifact.facts, publisher: collisionPublisher },
      evaluate: async () => { disagreementEvaluations++; throw new Error("unexpected-collision-evaluation"); },
      readAsset: path => {
        const bytes = artifact.readAsset(path);
        if (path !== "data/release.json") return bytes;
        const manifest = JSON.parse(new TextDecoder().decode(bytes));
        manifest.publisher = collisionPublisher;
        return new TextEncoder().encode(JSON.stringify(manifest));
      } };
  } };
  await assert.rejects(selectProjectReviewAndQuota({ ...initialMultiRequest, verifier: collisionVerifier,
    bindings: initialMultiRequest.bindings.map(binding => binding.digest === input.multi.replacement.digest
      ? { ...binding, publisher: collisionPublisher } : binding),
    planner: { plan: request => { disagreementPlans++; return planner.plan(request); } } }),
  { message: "project-publisher-namespace-collision" });
  assert.equal(disagreementPlans, 0);
  assert.equal(disagreementEvaluations, 0);
  const observeSelection = async (request: Parameters<typeof selectProjectReviewAndQuota>[0]) => {
    let captures = 0;
    const started = performance.now();
    const selected = await selectProjectReviewAndQuota({ ...request, verifier: { verify: async input => {
      captures++;
      return verifier.verify(input);
    } } });
    assert.equal(captures, multiInventory.length);
    return { selected, measurement: { elapsedMs: performance.now() - started, captures,
      selectedArtifacts: selected.plan.entries.length, plannerTurns: selected.plan.turns,
      reviewClosureSize: selected.review.selectedArtifacts.length, quotaClosureSize: selected.quota.selectedArtifacts.length } };
  };
  const measuredA = await observeSelection(initialMultiRequest);
  const multiA = measuredA.selected;
  // The real verified inventory includes an inert artifact-only dependency. It is selected
  // through the release graph without inventing a contribution or a point binding for it.
  const inertDependency = multiA.review.selectedArtifacts.find(value => value.entry.digest === input.base.digest);
  assert.equal(inertDependency?.role, "artifact-only");
  assert.equal(multiA.plan.pointBindings.some(binding => binding.consumer.digest === input.base.digest), false);
  assert.equal(multiA.plan.pointBindings.length, 2);
  const measuredB = await observeSelection(multiRequest(multiReplacement, { desiredRevision: "project/multi-2", configurationRevision: "project/multi-config-2",
    review: { limit: 5 } }, "multi-B", multiA.review));
  const multiB = measuredB.selected;
  assert.deepEqual(multiA.plan.entries.map(entry => entry.digest).sort(),
    [input.base.digest, input.multi.initial.digest, input.multi.quota.digest].sort());
  assert.deepEqual(multiB.plan.entries.map(entry => entry.digest).sort(),
    [input.base.digest, input.multi.replacement.digest, input.multi.quota.digest].sort());
  assert.deepEqual(multiB.plan.delta, [{ id: multiReplacement.id, action: "replace" }]);
  // Re-plan the exact earlier signed artifact against B's lock; never resurrect A's generation identity.
  const selectRollback = async (generationId = "multi-rollback-A") => {
    const rollback = (await observeSelection(multiRequest(multiInitial, {
      desiredRevision: "project/rollback-3", configurationRevision: "project/rollback-config-3", review: { limit: 80 },
    }, generationId, multiB.review))).selected;
    assert.deepEqual(rollback.plan.entries, multiA.plan.entries);
    assert.deepEqual(rollback.plan.delta, [{ id: multiInitial.id, action: "replace" }]);
    assert.equal(rollback.review.candidate.artifact.facts.digest, multiA.review.candidate.artifact.facts.digest);
    assert.notEqual(rollback.review.candidate.description.generationId, multiA.review.candidate.description.generationId);
    assert.notEqual(rollback.review.candidate.description.closureId, multiA.review.candidate.description.closureId);
    assert.equal(rollback.quota.candidate.description.closureId, multiB.quota.candidate.description.closureId);
    assert.equal(rollback.quota.candidate.description.generationId, multiB.quota.candidate.description.generationId);
    return rollback.review;
  };
  return { multiA, multiB, measuredA, measuredB, selectRollback };
}

/** Assertions stay outside editable project source; all mechanisms use its ordinary installed imports. */
export async function observeProjectReview(input: ProjectReviewInputs) {
  assert.deepEqual(await readdir(input.directory), [], "The qualification owns a fresh native parent");
  const planner = await createArtifactPlanner(Uint8Array.from(await readFile(fileURLToPath(
    import.meta.resolve("@extension-foundation/artifact-planner/solver.wasm")))));
  const verifier = createNodeArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot });
  const inventory = [input.base, input.initial, input.replacement];
  const bindingFor = (digest: string) => {
    const binding = input.bindings.find(value => value.digest === digest);
    assert.ok(binding, "Every signed candidate needs its independently supplied exact coordinate");
    return binding;
  };
  const initialBinding = bindingFor(input.initial.digest);
  const replacementBinding = bindingFor(input.replacement.digest);
  assert.equal(initialBinding.id, replacementBinding.id);
  assert.notEqual(input.initial.digest, input.replacement.digest);
  const installation = { domainId: "project/review-main", installationId: "project/installation-main",
    scope: input.initial.expected.scope, target: input.initial.expected.target };
  const configuration = { desiredRevision: "project/desired-1", configurationRevision: "project/config-1", review: { limit: 80 } };
  const originalBasis = captureProjectBasis(installation, configuration);
  const requests = () => inventory.map(({ signatureBytes, ...request }) => ({ ...request,
    expected: { ...request.expected }, trustedPublisher: { ...request.trustedPublisher }, signatureBundle: Uint8Array.from(signatureBytes) }));
  const select = (binding: ProjectArtifactBinding, settings: ProjectConfiguration, generationId: string,
    place: ProjectInstallation = originalBasis.installation, prior?: ProjectSelection) => {
    const basis = captureProjectBasis(place, settings);
    return selectProjectReview({ installation: place, configuration: settings, generationId, artifacts: requests(),
      bindings: input.bindings, planning: planningFor(input, binding, prior), planner, verifier, currentBasis: () => basis.basisId });
  };

  const { multiA, multiB, measuredA, measuredB } = await selectMultiProjectCandidates(input, originalBasis, planner, verifier);
  const retainedModule = (value: ProjectSelection) => value.candidate.artifact.facts.files.find(file =>
    file.path === value.candidate.artifact.facts.entry && file.kind === "module")?.digest;
  assert.equal(input.compatibility.executable, "sha256:3646459cf41b2c44e7bf81904ca8e71e3181eb7d586d37101a698c2a987885a9");
  assert.equal(retainedModule(multiA.review), input.compatibility.executable);
  assert.equal(multiA.review.plan, multiA.plan);
  assert.equal(multiA.quota.plan, multiA.plan);
  assert.deepEqual(multiA.review.selectedArtifacts.map(value => value.entry.digest).sort(), [input.base.digest, input.multi.initial.digest].sort());
  assert.deepEqual(multiA.quota.selectedArtifacts.map(value => value.entry.digest).sort(), [input.base.digest, input.multi.quota.digest].sort());
  assert.notEqual(multiB.review.candidate.description.closureId, multiA.review.candidate.description.closureId);
  assert.equal(multiB.quota.candidate.description.closureId, multiA.quota.candidate.description.closureId);
  assert.equal(multiB.quota.candidate.description.generationId, multiA.quota.candidate.description.generationId);

  // Pause the real verifier after the project has captured its caller-owned inputs.
  const captureEntered = Promise.withResolvers<void>();
  const captureProceed = Promise.withResolvers<void>();
  const mutableRequests = requests();
  const mutableBindings = input.bindings.map(value => ({ ...value }));
  const mutablePlanning = { ...planningFor(input, initialBinding), roots: [{ id: initialBinding.id, range: `=${initialBinding.version}` }] };
  let captures = 0;
  let mutateReturnedPlan: (() => void) | undefined;
  const selecting = selectProjectReview({ installation, configuration, generationId: "project-A", artifacts: mutableRequests,
    bindings: mutableBindings, planning: mutablePlanning, currentBasis: () => originalBasis.basisId,
    planner: { plan: request => {
      const result = planner.plan(request);
      if (result.status !== "planned") return result;
      const mutable = { ...result, entries: result.entries.map(value => ({ ...value })), delta: result.delta.map(value => ({ ...value })) };
      mutateReturnedPlan = () => {
        mutable.entries[0]!.digest = `sha256:${"f".repeat(64)}`;
        mutable.delta[0]!.id = "changed-after-selection";
        mutable.canonical = "changed-after-selection";
      };
      return mutable;
    } },
    verifier: { verify: async request => {
      if (++captures === 1) { captureEntered.resolve(); await captureProceed.promise; }
      return verifier.verify(request);
    } } });
  let initial: ProjectSelection;
  try {
    await entered(captureEntered.promise, selecting, "selection-completed-before-capture-barrier");
    installation.domainId = "mutated/domain";
    configuration.review.limit = 1;
    configuration.desiredRevision = "mutated/revision";
    mutableRequests[0]!.signatureBundle.fill(0);
    mutableRequests[0]!.expected.scope = "mutated/scope";
    mutableBindings[0]!.digest = `sha256:${"0".repeat(64)}`;
    mutablePlanning.roots[0]!.range = "=999.0.0";
    captureProceed.resolve();
    initial = await selecting;
  } finally { captureProceed.resolve(); }
  assert.equal(captures, 3, "The complete eligible inventory is captured, including an unselected version");
  assert.equal(initial.basisId, originalBasis.basisId);
  assert.equal(initial.configuration.review?.limit, 80);
  assert.equal(initial.candidate.artifact.facts.digest, input.initial.digest);
  assert.equal(retainedModule(initial), input.compatibility.executable);
  assert.equal("sha256:" + createHash("sha256").update(initial.candidate.encodedContributions).digest("hex"),
    input.compatibility.declarations);
  assert.deepEqual(initial.plan.entries.map(value => value.digest).sort(), [input.base.digest, input.initial.digest].sort());
  const retainedPlan = structuredClone(initial.plan);
  const retainedClosure = initial.candidate.description.closureId;
  assert.ok(mutateReturnedPlan);
  mutateReturnedPlan();
  assert.deepEqual(initial.plan, retainedPlan);
  assert.equal(initial.candidate.description.closureId, retainedClosure);
  for (const value of [initial.plan, initial.plan.entries, ...initial.plan.entries, initial.plan.delta, ...initial.plan.delta])
    assert.ok(Object.isFrozen(value));

  const settings = (revision: number, limit: number): ProjectConfiguration => ({ desiredRevision: `project/desired-${revision}`,
    configurationRevision: `project/config-${revision}`, review: { limit } });
  const replacement = await select(replacementBinding, settings(2, 5), "project-B", undefined, initial);
  assert.deepEqual(replacement.plan.delta, [{ id: replacementBinding.id, action: "replace" }]);
  const changedPlan = await select(initialBinding, replacement.configuration, "project-B", undefined, initial);
  assert.notEqual(changedPlan.candidate.description.closureId, replacement.candidate.description.closureId);
  const sibling = await select(initialBinding, originalBasis.configuration, "project-A",
    { ...originalBasis.installation, installationId: "project/installation-sibling" });
  assert.notEqual(sibling.candidate.description.closureId, initial.candidate.description.closureId);
  const failedInitial = await select(initialBinding, originalBasis.configuration, "project-initial-failure");
  const unsupported = input.bindings.map(value => ({ ...value, role: "artifact-only" as const }));
  let unsupportedEvaluations = 0;
  const inertVerifier: NodeArtifactVerifier = { verify: async request => {
    const artifact = await verifier.verify(request);
    return { ...artifact, evaluate: binding => { unsupportedEvaluations++; return artifact.evaluate(binding); } };
  } };
  await assert.rejects(selectProjectReview({ installation: originalBasis.installation, configuration: originalBasis.configuration,
    generationId: "project-unsupported", artifacts: requests(), bindings: unsupported, planning: planningFor(input, initialBinding),
    planner, verifier: inertVerifier, currentBasis: () => originalBasis.basisId }), /unsupported-project-selection/u);
  assert.equal(unsupportedEvaluations, 0);

  const borrowedPath = join(input.directory, "borrowed-project.txt");
  await writeFile(borrowedPath, "project-data-survives-generation-removal", { flag: "wx" });
  const borrowed = await open(borrowedPath, "r");
  const barriers = invocationBarriers();
  const budget = createNativeReviewBudget(3);
  const records: NativeReviewRecord[] = [];
  const observations = { evaluations: 0, effects: 0 };
  const environment: ProjectReviewEnvironment = { directory: input.directory, borrowed, records, observations,
    budget, beforeInvoke: barriers.beforeInvoke };
  const siblingRecords: NativeReviewRecord[] = [];
  const failedRecords: NativeReviewRecord[] = [];
  const controllers: ReturnType<typeof createProjectReviewHost>[] = [];
  const pending: Promise<unknown>[] = [];
  const preparedEntered = Promise.withResolvers<void>();
  const preparedProceed = Promise.withResolvers<void>();
  try {
    const synchronousOwner = createProjectReviewOwner(initial);
    const synchronousPorts = createProjectReviewPorts(() => initial, synchronousOwner, environment);
    const preparationError = new Error("project-port-preparation-failure");
    const closeError = new Error("project-port-synchronous-close-failure");
    let synchronousCloseCalls = 0;
    const synchronousHost = createProjectReviewHost({ initial, authority: synchronousOwner.authority,
      compatibility: synchronousPorts.compatibility, preparation: { open: () => ({
        prepare: () => { throw preparationError; },
        close: () => {
          if (++synchronousCloseCalls === 1) throw closeError;
          return Promise.resolve({ complete: true, settled: true, debts: [] });
        },
      }) } });
    controllers.push(synchronousHost);
    await assert.rejects(synchronousHost.start(), error => error === preparationError);
    const synchronousCleanup = synchronousHost.initialCleanup();
    assert.ok(synchronousCleanup);
    await assert.rejects(synchronousCleanup, error => error === closeError);
    for (let repeat = 0; repeat < 2; repeat++) {
      assert.equal(synchronousHost.close(), synchronousCleanup);
      assert.equal(synchronousHost.initialCleanup(), synchronousCleanup);
      await assert.rejects(synchronousHost.close(), error => error === closeError);
    }
    assert.equal(synchronousCloseCalls, 1);

    const owner = createProjectReviewOwner(initial);
    const selected = new Map([initial, replacement].map(value => [value.candidate.description.generationId, value]));
    const ports = createProjectReviewPorts(description => selected.get(description.generationId), owner, environment);
    const preparation: typeof ports.preparation = { open: context => {
      const custody = ports.preparation.open(context);
      return { prepare: async () => {
        const generation = await custody.prepare();
        if (context.request.candidate.generationId === "project-D") {
          preparedEntered.resolve();
          await preparedProceed.promise;
        }
        return generation;
      }, close: custody.close.bind(custody) };
    } };
    const host = createProjectReviewHost({ initial, authority: owner.authority, ...ports, preparation });
    controllers.push(host);
    const runtime = await host.start();
    const siblingOwner = createProjectReviewOwner(sibling);
    const siblingEnvironment = { ...environment, records: siblingRecords, observations: { evaluations: 0, effects: 0 },
      beforeInvoke: async () => {} };
    const siblingPorts = createProjectReviewPorts(() => sibling, siblingOwner, siblingEnvironment);
    const siblingHost = createProjectReviewHost({ initial: sibling, authority: siblingOwner.authority, ...siblingPorts });
    controllers.push(siblingHost);
    const siblingRuntime = await siblingHost.start();
    assert.equal(records.length, 1);
    assert.equal(siblingRecords.length, 1);
    assert.notEqual(records[0]!.path, siblingRecords[0]!.path);
    returned(await runtime.invoke({ title: "123456789" }), "project-A", null);
    returned(await siblingRuntime.invoke({ title: "123456789" }), "project-A", null);

    owner.setDesired(replacement);
    const beforeRefusal = { ...observations, files: records.length };
    assert.deepEqual(ports.compatibility.check({ candidate: changedPlan.candidate.description, current: owner.authority.read() }),
      { status: "refused", reason: "unselected-project-candidate" });
    // LMU retains attempted generation IDs, including planning refusals; use a separate unknown request.
    const incompatible = start(runtime, "project-incompatible", { ...changedPlan.candidate.description, generationId: "project-incompatible" });
    const incompatibleResult = await incompatible.completion;
    assert.deepEqual(incompatibleResult.planning, { status: "refused", reason: "unselected-project-candidate" });
    assert.equal(incompatibleResult.preparation.status, "not-started");
    assert.equal((await incompatible.firstPublication).status, "not-requested");
    assert.deepEqual({ ...observations, files: records.length }, beforeRefusal);

    owner.setGrant(true);
    const heldA = barriers.arm("project-A");
    const a = runtime.invoke({ title: "x".repeat(90), publish: true });
    pending.push(a);
    await entered(heldA.entered, a, "initial-work-completed-before-barrier");
    const update = start(runtime, "project-A-to-B", replacement.candidate.description);
    pending.push(update.completion);
    assert.equal((await update.firstPublication).status, "committed");
    assert.ok(update.inspect().holds.includes("work"));
    assert.ok(records[0]!.file.fd >= 0);
    const finding = "Title length 9 exceeds 5";
    returned(await runtime.invoke({ title: "123456789", publish: true }), "project-B", finding, true);
    returned(await siblingRuntime.invoke({ title: "123456789" }), "project-A", null);
    heldA.release();
    returned(await a, "project-A", "Title length 90 exceeds 80");
    assert.equal((await update.completion).publication.status, "committed");
    await closedFiles([records[0]!]);
    assert.deepEqual(owner.findings(), [finding]);

    const revoked = barriers.arm("project-B");
    const admittedBeforeRevocation = runtime.invoke({ title: "123456789", publish: true });
    pending.push(admittedBeforeRevocation);
    await entered(revoked.entered, admittedBeforeRevocation, "revoked-work-completed-before-barrier");
    owner.setGrant(false);
    revoked.release();
    returned(await admittedBeforeRevocation, "project-B", finding);
    assert.deepEqual(owner.findings(), [finding]);

    // The running Host resolves an ordinary newly selected candidate, not a startup-only inventory.
    const configured = await select(replacementBinding, settings(3, 6), "project-C", undefined, replacement);
    assert.equal(configured.candidate.artifact.facts.digest, replacement.candidate.artifact.facts.digest);
    assert.notEqual(configured.candidate.description.closureId, replacement.candidate.description.closureId);
    selected.set(configured.candidate.description.generationId, configured);
    owner.setDesired(configured);
    const configUpdate = start(runtime, "project-config-only", configured.candidate.description);
    pending.push(configUpdate.completion);
    assert.equal((await configUpdate.firstPublication).status, "committed");
    await configUpdate.completion;
    returned(await runtime.invoke({ title: "123456" }), "project-C", null);
    returned(await runtime.invoke({ title: "1234567" }), "project-C", "Title length 7 exceeds 6");

    const stale = await select(replacementBinding, settings(4, 4), "project-D", undefined, configured);
    selected.set(stale.candidate.description.generationId, stale);
    owner.setDesired(stale);
    const originalHead = owner.authority.read().head;
    const outdated = start(runtime, "project-stale-preparation", stale.candidate.description);
    pending.push(outdated.completion);
    await entered(preparedEntered.promise, outdated.completion, "update-completed-before-prepared-barrier");
    assert.equal(outdated.inspect().preparation.status, "pending");
    assert.ok(records.find(value => value.generationId === "project-D")!.file.fd >= 0);
    owner.setDesired(captureProjectBasis(originalBasis.installation, settings(5, 3)));
    assert.deepEqual(owner.authority.read().head, originalHead);
    preparedProceed.resolve();
    const publication = await outdated.firstPublication;
    assert.equal(publication.status, "rejected");
    if (publication.status !== "rejected") throw new Error("stale-project-publication-was-not-rejected");
    assert.equal(publication.receipt.reason, "stale-project-basis");
    assert.deepEqual(owner.authority.read().head, originalHead);
    const originalCompletion = await outdated.completion;
    assert.equal(originalCompletion.publication.status, "rejected");
    assert.equal(await outdated.firstPublication, publication);
    assert.deepEqual(await owner.authority.lookup(publication.receipt.request), { status: "known", receipt: publication.receipt });
    await closedFiles([records.find(value => value.generationId === "project-D")!]);
    returned(await runtime.invoke({ title: "1234567" }), "project-C", "Title length 7 exceeds 6");

    owner.setGrant(true);
    const draining = barriers.arm("project-C");
    const admittedBeforeDisable = runtime.invoke({ title: "1234567", publish: true });
    pending.push(admittedBeforeDisable);
    await entered(draining.entered, admittedBeforeDisable, "disabled-work-completed-before-barrier");
    owner.setEnabled(false);
    const closing = host.close();
    const refused = await runtime.invoke({ title: "1234567" });
    assert.equal(refused.status, "refused");
    if (refused.status !== "refused") throw new Error("disabled-project-ran-new-work");
    assert.equal(refused.reason, "boundary-closed");
    assert.equal(runtime.inspect().ownershipReleased, false);
    assert.ok(records.find(value => value.generationId === "project-C")!.file.fd >= 0);
    draining.release();
    returned(await admittedBeforeDisable, "project-C", "Title length 7 exceeds 6");
    assert.equal((await closing).complete, true);
    assert.equal(runtime.inspect().ownershipReleased, true);
    await closedFiles(records);
    assert.ok(siblingRecords[0]!.file.fd >= 0);
    returned(await siblingRuntime.invoke({ title: "123456789" }), "project-A", null);
    assert.equal((await siblingHost.close()).complete, true);
    await closedFiles(siblingRecords);
    for (const record of [...records, ...siblingRecords]) {
      await rm(record.path);
      await assert.rejects(stat(record.path), { code: "ENOENT" });
    }
    assert.equal(await readFile(borrowedPath, "utf8"), "project-data-survives-generation-removal");
    await borrowed.stat();
    assert.equal(budget.observed.held, 0);
    assert.equal(observations.evaluations, 4);
    assert.equal(siblingEnvironment.observations.evaluations, 1);

    const failedOwner = createProjectReviewOwner(failedInitial);
    const failedBudget = createNativeReviewBudget(1);
    const failedObservations = { evaluations: 0, effects: 0 };
    const failedEnvironment: ProjectReviewEnvironment = { ...environment, records: failedRecords, observations: failedObservations,
      budget: failedBudget, afterAcquire: async () => { throw new Error("project-initial-acquire-failure"); },
      beforeNativeClose: async () => { throw new Error("project-initial-close-refusal"); } };
    const failedPorts = createProjectReviewPorts(() => failedInitial, failedOwner, failedEnvironment);
    const failedHost = createProjectReviewHost({ initial: failedInitial, authority: failedOwner.authority, ...failedPorts });
    controllers.push(failedHost);
    await assert.rejects(failedHost.start(), /project-initial-acquire-failure/u);
    const originalCleanup = failedHost.initialCleanup();
    assert.ok(originalCleanup);
    const debt = await originalCleanup;
    assert.equal(debt.complete, false);
    assert.equal(debt.settled, true);
    assert.equal(debt.debts.length, 1);
    assert.equal(failedHost.close(), originalCleanup);
    assert.equal(failedHost.initialCleanup(), originalCleanup);
    assert.equal(failedRecords.length, 1);
    const retained = failedRecords[0]!;
    assert.ok(retained.file.fd >= 0);
    assert.equal(retained.closeAttempts, 1);
    assert.equal(retained.releases, 0);
    await retained.file.stat();
    assert.equal(failedBudget.observed.held, 1);
    assert.deepEqual(failedObservations, { evaluations: 0, effects: 0 });
    // Emergency test hygiene does not retry the failed owner or rewrite its incomplete report.
    await retained.file.close();
    await assert.rejects(retained.file.stat(), { code: "EBADF" });
    assert.equal(await failedHost.close(), debt);
    assert.equal(failedBudget.observed.held, 1);
    assert.equal(retained.releases, 0);
    await rm(retained.path);
    assert.equal(await readFile(borrowedPath, "utf8"), "project-data-survives-generation-removal");
    assert.deepEqual(owner.findings(), [finding]);
    const lifecycleStarted = performance.now();
    const multiLifecycle = await observeMultiLifecycle(multiA, multiB, environment);
    const lifecycleElapsedMs = performance.now() - lifecycleStarted;
    const sharedDependency = await observeSharedDependencyUpdate(input, multiB, planner, verifier, environment);
    assert.equal(await readFile(borrowedPath, "utf8"), "project-data-survives-generation-removal");
    return { profile: "project-review-integration-v1", completeCandidateCaptures: captures,
      selectedInitialDigests: initial.plan.entries.map(value => value.digest).sort(),
      selectedReplacementDigest: replacement.candidate.artifact.facts.digest,
      callerSnapshotPreserved: true, plannerSnapshotPreserved: true, unsupportedEvaluations,
      compatibility: { baseline: input.compatibility, oldBytesUsed: true,
        newSignedDigest: initial.candidate.artifact.facts.digest, newMultiSignedDigest: multiA.review.candidate.artifact.facts.digest },
      multiSelection: { initial: multiA.plan.entries, replacement: multiB.plan.entries, delta: multiB.plan.delta,
        independentClosurePreserved: true, sharedArtifact: input.base.digest, lifecycle: multiLifecycle,
        refusedBeforeCapture: ["duplicate-domain", "outdated-basis"],
        measurements: { profile: "finite-two-domain-qualification", runtime: process.version,
          platform: process.platform, arch: process.arch, initial: measuredA.measurement, replacement: measuredB.measurement,
          lifecycleElapsedMs, processRssBytes: process.memoryUsage().rss,
          processMaxRssKiB: process.resourceUsage().maxRSS } },
      sharedDependency,
      alteredPlanRefused: incompatibleResult.planning.status,
      lateSelectionAfterStart: true,
      retainedA: "Title length 90 exceeds 80", activeB: finding, configurationOnly: "Title length 7 exceeds 6",
      stalePublication: publication.receipt.reason, receiverRevocationPreserved: true, sameDomainGenerationDifferentInstallations: true,
      disabledReason: refused.reason, normalRemovedFiles: records.length + siblingRecords.length,
      evaluations: observations.evaluations, acceptedFindings: owner.findings(), borrowedDataPreserved: true,
      synchronousCloseFailure: { originalCloseCalls: synchronousCloseCalls, originalRejectionRetained: true },
      initialFailure: { originalCleanup: "incomplete", retainedDescriptor: true, closeAttempts: retained.closeAttempts,
        retainedPermitAfterEmergencyClose: failedBudget.observed.held, emergencyPhysicalCloseOnly: true } };
  } finally {
    barriers.releaseAll();
    preparedProceed.resolve();
    await Promise.allSettled(pending);
    for (const controller of controllers) await controller.close().catch(() => undefined);
    // Any remaining descriptor is test teardown only; incomplete owner reports above remain unchanged.
    for (const record of [...records, ...siblingRecords, ...failedRecords]) {
      if (record.file.fd >= 0) await record.file.close();
    }
    await borrowed.close();
  }
}
